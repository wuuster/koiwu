import { expect, test, type Page } from '@playwright/test';
import { expectNoViolations } from './axe';

const open = async (page: Page, query = '') => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto(`/?case=charts&${query}`);
  await expect(page.getByRole('group', { name: 'Amount by city' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Price by day' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Close against open' })).toBeVisible();
  return problems;
};
const filters = (page: Page) => page.evaluate(() => (window as unknown as { chartState: { filters: unknown[] } }).chartState.filters);
const plot = (page: Page, name: string) => page.getByRole('group', { name, exact: true });
const figure = (page: Page, name: string) => page.locator('figure[data-hl="chart"]', { hasText: name }).first();
const names = ['Amount by city', 'Amount and volume by city', 'Rows by city', 'Amount over time', 'Close over time', 'Distribution of amount', 'Close against open', 'Price by day'];

for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => page.emulateMedia({ colorScheme: theme }));

    test('every chart passes axe, and so does every table view', async ({ page }) => {
      const problems = await open(page, `theme=${theme}`);
      await expectNoViolations(page);
      for (const name of names) await figure(page, name).getByRole('button', { name: /^View .+ as table$/ }).click();
      await expect(page.locator('figure[data-hl="chart"] table')).toHaveCount(names.length);
      await expectNoViolations(page);
      expect(problems).toEqual([]);
    });
  });
}

test('every chart has a view-as-table button, and the table has the numbers', async ({ page }) => {
  await open(page);
  const buttons = page.getByRole('button', { name: /^View .+ as table$/ });
  await expect(buttons).toHaveCount(names.length);
  await figure(page, 'Amount by city').getByRole('button', { name: /^View .+ as table$/ }).click();
  const table = page.getByRole('table', { name: 'Amount by city: data' });
  await expect(table.getByRole('row')).toHaveCount(5);
  await expect(table.getByRole('columnheader', { name: 'Sum of amount' })).toBeVisible();
  await figure(page, 'Amount by city').getByRole('button', { name: /^View .+ as chart$/ }).click();
  await expect(plot(page, 'Amount by city')).toBeVisible();
});

test('choosing a bar filters the others and the table, but not its own chart or the donut of the same column', async ({ page }) => {
  await open(page);
  const bars = plot(page, 'Amount by city');
  await bars.locator('[data-hl-part="hit"]').first().click();
  await expect.poll(() => filters(page)).toHaveLength(1);
  // The bar chart still shows every city (it skips its own filter); the total card and the rows follow the choice.
  await expect(bars.locator('[data-hl-part="row"]')).toHaveCount(4);
  await expect(bars.locator('[data-selected]')).toHaveCount(1);
  await expect(page.locator('[data-hl="stat-card"]', { hasText: 'Rows' }).getByLabel(/^Rows:/)).toHaveAttribute('aria-label', 'Rows: 180');
  await expect(plot(page, 'Rows by city').locator('[data-hl-part="slice"]')).toHaveCount(4);
  // Clicking the same bar again clears it.
  await bars.locator('[data-hl-part="hit"]').first().click();
  await expect.poll(() => filters(page)).toHaveLength(0);
});

test('the keyboard reaches a bar, says what it is, and chooses it', async ({ page }) => {
  await open(page);
  const bars = plot(page, 'Amount by city');
  await bars.focus();
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-hooklink-live]').first()).toContainText(/Kyiv|Lima|Oslo|Pune/);
  await page.keyboard.press('Enter');
  await expect.poll(() => filters(page)).toHaveLength(1);
  await expect(page.locator('[data-hooklink-live]').first()).toContainText('Showing');
  await page.keyboard.press('Escape');
});

test('a range can be typed, and it filters everything else', async ({ page }) => {
  await open(page);
  const hist = figure(page, 'Distribution of amount');
  await hist.getByLabel('From').fill('10');
  await hist.getByLabel('To').fill('20');
  await hist.getByRole('button', { name: 'Apply' }).click();
  await expect.poll(() => filters(page)).toHaveLength(1);
  // The histogram keeps its own bins; the line chart now follows the range.
  await expect(plot(page, 'Distribution of amount').locator('[data-dim]').first()).toBeAttached();
  await hist.getByRole('button', { name: 'Clear' }).click();
  await expect.poll(() => filters(page)).toHaveLength(0);
});

test('two clicks on a line chart choose a range of time', async ({ page }) => {
  await open(page);
  const svg = plot(page, 'Amount over time').locator('svg');
  const box = (await svg.boundingBox())!;
  await svg.click({ position: { x: box.width * 0.3, y: 60 } });
  await expect(page.locator('[data-hooklink-live]').first()).toContainText('Range starts');
  await svg.click({ position: { x: box.width * 0.6, y: 60 } });
  await expect.poll(() => filters(page)).toHaveLength(1);
  await expect(plot(page, 'Amount over time').locator('[data-hl-part="range-mark"]')).toBeVisible();
});

test('a candle shows open, high, low and close by keyboard', async ({ page }) => {
  await open(page);
  await plot(page, 'Price by day').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-hooklink-live]').first()).toContainText(/open .*high .*low .*close/);
});

test('works right to left, in forced colors and with reduced motion', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active', reducedMotion: 'reduce' });
  await open(page, 'dir=rtl');
  await expectNoViolations(page);
});

test('HL-87: each histogram bin selects exactly the rows it counted', async ({ page }) => {
  await open(page);
  await figure(page, 'Distribution of amount').getByRole('button', { name: /^View .+ as table$/ }).click();
  const cells = await page.getByRole('table', { name: 'Distribution of amount: data' }).locator('tbody tr').evaluateAll((rows) => rows.map((row) => row.lastElementChild!.textContent!));
  const counts = cells.map((text) => Number(text.replace(/,/g, '')));
  expect(counts.length).toBe(20);
  await figure(page, 'Distribution of amount').getByRole('button', { name: /^View .+ as chart$/ }).click();
  const hits = plot(page, 'Distribution of amount').locator('[data-hl-part="hit"]');
  for (const [i, expected] of counts.entries()) {
    await hits.nth(i).click();
    await expect
      .poll(() => page.evaluate(async () => {
        const w = window as unknown as { chartData: { source: { getRows(q: unknown, r: unknown): Promise<{ total: number }> } }; chartState: { filters: unknown[] } };
        return (await w.chartData.source.getRows({ filters: w.chartState.filters }, { offset: 0, limit: 1 })).total;
      }))
      .toBe(expected);
  }
});

test('HL-92: the first click of a candle range is forgotten when another chart changes the data', async ({ page }) => {
  await open(page);
  const candles = plot(page, 'Price by day');
  const box = (await candles.locator('svg').boundingBox())!;
  await candles.locator('svg').click({ position: { x: box.width / 2, y: 60 } });
  await expect(candles.locator('[data-hl-part="range-mark"]')).toBeAttached();
  await plot(page, 'Amount by city').locator('[data-hl-part="hit"]').first().click();
  await expect(candles.locator('[data-hl-part="range-mark"]')).toHaveCount(0);
});

// Sibling of HL-105 (a histogram's bars ran past the right edge): whatever a chart draws, it draws inside its own picture.
test('HL-105: no bar, candle, slice or hit area is drawn outside its chart', async ({ page }) => {
  await open(page);
  for (const name of names) {
    const outside = await figure(page, name).locator('svg').first().evaluate((svg) => {
      const frame = svg.getBoundingClientRect();
      const parts = [...svg.querySelectorAll('[data-hl-part]')].filter((part) => !['baseline', 'axis', 'grid', 'tick'].includes(part.getAttribute('data-hl-part')!));
      return parts
        .map((part) => ({ part: part.getAttribute('data-hl-part')!, box: part.getBoundingClientRect() }))
        .filter(({ box }) => box.width > 0 && box.height > 0 && (box.left < frame.left - 1 || box.right > frame.right + 1 || box.top < frame.top - 1 || box.bottom > frame.bottom + 1))
        .map(({ part, box }) => `${part} x ${Math.round(box.left - frame.left)}..${Math.round(box.right - frame.left)} of ${Math.round(frame.width)}, y ${Math.round(box.top - frame.top)}..${Math.round(box.bottom - frame.top)} of ${Math.round(frame.height)}`);
    });
    expect(outside, name).toEqual([]);
  }
});
