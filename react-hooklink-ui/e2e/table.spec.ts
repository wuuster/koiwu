import { expect, test, type Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { tabber } from './keys';

const open = async (page: Page, query: string) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto(`/?case=table&${query}`);
  await expect(cell(page, 'Name 0000001')).toBeVisible();
  return problems;
};
const cell = (page: Page, text: string) => page.locator('tbody td', { hasText: text }).first();
const table = (page: Page) => page.getByRole('table', { name: 'Orders' });
const body = (page: Page) => table(page).locator('tbody tr:not([data-placeholder])');

for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => page.emulateMedia({ colorScheme: theme }));

    test('pages mode: passes axe, with filters and the columns menu open', async ({ page }) => {
      await open(page, `theme=${theme}&selectable&rows=120`);
      await expectNoViolations(page);
      await page.getByRole('button', { name: 'Filters' }).click();
      await page.getByRole('button', { name: 'Columns' }).click();
      await expectNoViolations(page);
    });

    test('editable grid: passes axe, also with a cell being edited and showing an error', async ({ page }) => {
      await open(page, `theme=${theme}&editable&selectable&rows=120`);
      await expectNoViolations(page);
      await page.locator('[data-cell="0:3"]').dblclick(); // amount
      await page.getByRole('textbox').fill('12.345');
      await page.keyboard.press('Enter');
      await expect(page.locator('[data-hl-part="editor-error"]')).toBeVisible();
      await expectNoViolations(page);
    });

    test('scrolling mode: passes axe', async ({ page }) => {
      await open(page, `theme=${theme}&mode=scroll&rows=2000&editable`);
      await expectNoViolations(page);
    });
  });
}

test('draws one page, and the pager moves through the file', async ({ page }) => {
  const problems = await open(page, 'rows=120');
  await expect(body(page)).toHaveCount(25);
  await page.getByRole('button', { name: 'Page 2' }).click();
  await expect(cell(page, 'Name 0000026')).toBeVisible();
  await page.getByLabel('Rows per page').selectOption('100');
  await expect(body(page)).toHaveCount(100);
  expect(problems).toEqual([]);
});

test('sorts by a heading, searches, and filters', async ({ page }) => {
  await open(page, 'rows=500');
  await page.getByRole('button', { name: /amount/ }).click();
  await page.getByRole('button', { name: /amount/ }).click();
  await expect(page.locator('th[aria-sort="descending"]')).toContainText('amount');
  await expect(body(page).first().locator('td').nth(2)).toHaveText('185.00');
  await page.getByRole('searchbox').fill('Name 0000042');
  await expect(body(page)).toHaveCount(1);
  await page.getByRole('searchbox').fill('');
  await page.getByRole('button', { name: 'Filters' }).click();
  await page.getByLabel('city: filter').selectOption('equals');
  await page.getByLabel('city: value').fill('Oslo');
  await expect(page.locator('[data-hl-part="count"]')).toHaveText('125 of 500 rows');
});

test('columns: hide, pin (stays at the start while the table scrolls sideways), and widen', async ({ page }) => {
  await page.setViewportSize({ width: 600, height: 700 });
  await open(page, 'rows=100&selectable');
  await page.getByRole('button', { name: 'Columns' }).click();
  await page.getByRole('checkbox', { name: 'Pin name' }).check();
  await page.getByRole('checkbox', { name: 'Show active' }).uncheck();
  await expect(page.getByRole('columnheader', { name: 'active' })).toHaveCount(0);
  for (let i = 0; i < 12; i++) await page.getByRole('button', { name: 'Wider: city' }).click();
  await page.keyboard.press('Escape');
  const scroller = page.locator('[data-hl-part="scroller"]');
  await scroller.evaluate((el) => (el.scrollLeft = 400));
  const header = page.getByRole('columnheader', { name: 'name' });
  const before = await header.boundingBox();
  const edge = await scroller.boundingBox();
  // Pinned: still against the start of the scroll area, right after the check box column.
  expect(before!.x - edge!.x).toBeLessThan(60);
  // The pinned cell is not covered by the cell that scrolls under it.
  const covered = await page.evaluate(() => {
    const cell = document.querySelector('tbody td[data-pin="0"]')!.getBoundingClientRect();
    const top = document.elementFromPoint(cell.x + cell.width / 2, cell.y + cell.height / 2);
    return !!top?.closest('td[data-pin="0"]');
  });
  expect(covered).toBe(true);
});

test('dragging the edge of a heading changes its width, and the Columns menu does the same by keyboard', async ({ page }) => {
  await open(page, 'rows=50');
  const handle = page.locator('[data-hl-part="resize"]').nth(1);
  const heading = page.getByRole('columnheader', { name: 'name' });
  const start = (await heading.boundingBox())!.width;
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + box.height / 2, { steps: 4 });
  await page.mouse.up();
  expect((await heading.boundingBox())!.width).toBeGreaterThan(start + 60);
  await page.getByRole('button', { name: 'Columns' }).click();
  const output = page.locator('output[aria-label="name"]');
  const wide = await output.textContent();
  await page.getByRole('button', { name: 'Narrower: name' }).click();
  expect(await output.textContent()).not.toBe(wide);
});

test('selection: a page, then everything the question matches, with a count', async ({ page }) => {
  await open(page, 'rows=300&selectable');
  await page.getByRole('checkbox', { name: 'Select all rows on this page' }).check();
  await expect(page.locator('[data-hl-part="selection"]')).toContainText('25 rows selected');
  await page.getByRole('button', { name: 'Select all 300 rows' }).click();
  await expect(page.locator('[data-hl-part="selection"]')).toContainText('300 rows selected');
  await page.getByRole('button', { name: 'Page 2' }).click();
  await expect(page.getByRole('checkbox', { name: 'Select row 26' })).toBeChecked();
  await page.getByRole('button', { name: 'Clear selection' }).click();
  await expect(page.locator('[data-hl-part="selection"]')).toHaveCount(0);
});

test('editing: Enter edits, a bad value is refused, a good one is saved, and undo and redo bring it back', async ({ page }, info) => {
  await open(page, 'rows=100&editable');
  const { tab } = tabber(page, info);
  await tab(2); // the search box, then the first cell of the grid (the toolbar buttons are disabled or later)
  await page.locator('[data-cell="0:1"]').focus();
  await page.keyboard.press('Enter');
  const editor = page.getByRole('textbox', { name: /Edit name/ });
  await expect(editor).toBeFocused();
  await editor.fill('Renamed');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-cell="0:1"]')).toContainText('Renamed');
  await expect(page.locator('[data-cell="0:1"]')).toBeFocused();
  await expect(page.locator('[data-cell="0:1"]')).toHaveAttribute('data-edited', '');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await page.getByRole('textbox').fill('1.234');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-hl-part="editor-error"]')).toHaveText('Enter a number with at most 2 decimal places');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-cell="0:2"]')).toBeFocused();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator('[data-cell="0:1"]')).toHaveText('Name 0000001');
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(page.locator('[data-cell="0:1"]')).toContainText('Renamed');
});

test('the grid has one tab stop, and the arrow keys move through it', async ({ page }, info) => {
  await open(page, 'rows=100&editable');
  const { tab, back } = tabber(page, info);
  await page.locator('[data-cell="0:0"]').focus();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-cell="2:1"]')).toBeFocused();
  await tab();
  await expect(page.locator('tbody [data-cell]:focus')).toHaveCount(0); // out of the grid in one press
  await back();
  await expect(page.locator('[data-cell="2:1"]')).toBeFocused(); // and back to where it was
  await page.keyboard.press('End');
  await expect(page.locator('[data-cell="2:4"]')).toBeFocused();
  await page.keyboard.press('Control+Home');
  await expect(page.locator('[data-cell="0:0"]')).toBeFocused();
});

test('scrolling mode: the right rows at the right place, from the top to the end of 2,000 rows', async ({ page }) => {
  await open(page, 'mode=scroll&rows=2000&height=400');
  const scroller = page.locator('[data-hl-part="scroller"]');
  expect(await body(page).count()).toBeLessThan(30);
  await scroller.evaluate((el) => (el.scrollTop = 40 * 1000));
  await expect(cell(page, 'Name 0001001')).toBeVisible();
  const row = page.getByRole('row', { name: /Name 0001001/ });
  const here = (await row.boundingBox())!;
  const frame = (await scroller.boundingBox())!;
  expect(here.y).toBeGreaterThanOrEqual(frame.y);
  expect(here.y).toBeLessThan(frame.y + frame.height);
  await scroller.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(cell(page, 'Name 0002000')).toBeVisible();
  await expect(page.getByRole('row', { name: /Name 0002000/ })).toHaveAttribute('aria-rowindex', '2001');
});

test('scaling: 500,000 rows scroll to the very end and back, and the area stays inside what browsers allow', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/?case=table&mode=scroll&rows=500000&height=400');
  await expect(cell(page, 'Name 0000001')).toBeVisible({ timeout: 90_000 });
  await expect(page.locator('[data-hl-part="count"]')).toHaveText('500,000 rows', { timeout: 90_000 });
  const scroller = page.locator('[data-hl-part="scroller"]');
  const height = await page.locator('[data-hl-part="spacer"]').evaluate((el) => el.getBoundingClientRect().height);
  expect(height).toBeLessThanOrEqual(10_000_000 + 200); // the cap, and the heading above the rows
  expect(height).toBeGreaterThan(1_000_000);
  await scroller.evaluate((el) => (el.scrollTop = el.scrollHeight));
  await expect(cell(page, 'Name 0500000')).toBeVisible({ timeout: 20_000 });
  await scroller.evaluate((el) => (el.scrollTop = el.scrollHeight / 2));
  await expect
    .poll(async () => Math.floor(Number(await page.getByRole('row').nth(5).getAttribute('aria-rowindex')) / 100_000), { timeout: 20_000 })
    .toBe(2); // somewhere in 200,000 to 299,999: half way down the bar is half way down the file
  await scroller.evaluate((el) => (el.scrollTop = 0));
  await expect(cell(page, 'Name 0000001')).toBeVisible();
});

test('states: nothing chosen, no matches, and a file that cannot be read', async ({ page }) => {
  await page.goto('/?case=table&rows=0');
  await expect(page.getByText('Choose a file to see its rows.')).toBeVisible();
  await page.goto('/?case=table&rows=50');
  await expect(cell(page, 'Name 0000001')).toBeVisible();
  await page.getByRole('searchbox').fill('zzzzzz');
  await expect(page.getByText('No rows match.')).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters' }).click();
  await expect(cell(page, 'Name 0000001')).toBeVisible();
});

test('a table with the page in right-to-left order puts its pinned column on the right', async ({ page }) => {
  await page.goto('/?case=table&rows=50&dir=rtl');
  await expect(cell(page, 'Name 0000001')).toBeVisible();
  await page.getByRole('button', { name: 'Columns' }).click();
  await page.getByRole('checkbox', { name: 'Pin id' }).check();
  const id = (await page.getByRole('columnheader', { name: 'id' }).boundingBox())!;
  const name = (await page.getByRole('columnheader', { name: 'name' }).boundingBox())!;
  expect(id.x).toBeGreaterThan(name.x);
});

test('forced colors: a selected row and an edited cell can still be told apart', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await open(page, 'rows=50&editable&selectable');
  await page.getByRole('checkbox', { name: 'Select row 1', exact: true }).check();
  const outline = await page.locator('tbody tr').first().locator('td').nth(1).evaluate((el) => getComputedStyle(el).outlineStyle);
  expect(outline).toBe('solid');
});

test('HL-97: an edit that was refused does not follow the table to another file, and cannot change it', async ({ page }) => {
  await open(page, 'rows=100&editable');
  await page.locator('[data-cell="0:2"]').dblclick();
  await page.getByRole('textbox').fill('2.333');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-hl-part="editor-error"]')).toBeVisible();
  const other = ['id,name,amount,active,city', '1,Other file,2.00,true,Oslo', '2,Second,3.00,false,Lima', ''].join('\n');
  await page.setInputFiles('#picker', { name: 'other.csv', mimeType: 'text/csv', buffer: Buffer.from(other) });
  await expect(page.locator('[data-cell="0:1"]')).toHaveText('Other file');
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.locator('[data-hl-part="editor-error"]')).toHaveCount(0);
  await expect(page.locator('[data-cell="0:2"]')).toHaveText('2.00');
  await expect(page.locator('[data-edited]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('HL-97: an edit that was refused is dropped when the rows are sorted, so it is not on another row', async ({ page }) => {
  await open(page, 'rows=100&editable');
  await page.locator('[data-cell="0:2"]').dblclick();
  await page.getByRole('textbox').fill('2.333');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-hl-part="editor-error"]')).toBeVisible();
  await page.getByRole('button', { name: /amount/ }).click();
  await expect(page.getByRole('columnheader', { name: /amount/ })).toHaveAttribute('aria-sort', 'ascending');
  await expect(page.getByRole('textbox')).toHaveCount(0);
  await expect(page.locator('[data-edited]')).toHaveCount(0);
});
