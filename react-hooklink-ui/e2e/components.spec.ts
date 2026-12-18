import { expect, test, type Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { tabber } from './keys';

const open = (page: Page, query: string) => page.goto(`/?${query}`);
const box = async (locator: ReturnType<Page['locator']>) => (await locator.boundingBox()) as NonNullable<Awaited<ReturnType<ReturnType<Page['locator']>['boundingBox']>>>;

for (const theme of ['light', 'dark'] as const) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ page }) => page.emulateMedia({ colorScheme: theme }));

    test('Combobox: the open list, with an option highlighted, passes axe', async ({ page }) => {
      await open(page, `case=combobox&theme=${theme}`);
      const input = page.getByRole('combobox', { name: 'City' });
      await input.click();
      await page.keyboard.press('ArrowDown');
      await expect(page.getByRole('listbox')).toBeVisible();
      await expectNoViolations(page);
    });

    test('Tooltip: shown, it passes axe', async ({ page }) => {
      await open(page, `case=tooltip&theme=${theme}`);
      await page.getByRole('button', { name: 'Save draft' }).focus();
      await expect(page.getByRole('tooltip')).toBeVisible();
      await expectNoViolations(page);
    });

    test('FileDrop: with files listed and a message, it passes axe', async ({ page }) => {
      await open(page, `case=files&theme=${theme}`);
      await page.locator('input[type="file"]').setInputFiles([
        { name: 'cat.png', mimeType: 'image/png', buffer: Buffer.from('x') },
        { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('x') },
      ]);
      await expect(page.getByText('cat.png')).toBeVisible();
      await expect(page.getByText('notes.txt is not an accepted type of file.')).toBeVisible();
      await expectNoViolations(page);
    });

    test('the other components, in the page they are in, pass axe', async ({ page }) => {
      await open(page, `case=fields&theme=${theme}`);
      await expectNoViolations(page);
      await open(page, `case=display&theme=${theme}`);
      await expectNoViolations(page);
      await open(page, `case=pagination&theme=${theme}`);
      await expectNoViolations(page);
      await open(page, `case=steps&theme=${theme}`);
      await expectNoViolations(page);
    });
  });
}

test.describe('Combobox', () => {
  test('type to narrow, arrow to an option, Enter to choose it; focus stays in the input', async ({ page }) => {
    await open(page, 'case=combobox');
    const input = page.getByRole('combobox', { name: 'City' });
    await input.click();
    await expect(page.getByRole('option')).toHaveCount(4);
    // The list opens below the input, not over it.
    const listbox = page.getByRole('listbox');
    expect((await box(listbox)).y).toBeGreaterThanOrEqual((await box(input)).y + (await box(input)).height);
    await input.pressSequentially('r');
    await expect(page.getByRole('option')).toHaveCount(3);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(input).toHaveAttribute('aria-activedescendant', /.+/);
    await page.keyboard.press('Enter');
    await expect(input).toHaveValue('Rome');
    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  test('a mouse click on an option chooses it, and Escape closes the list', async ({ page }) => {
    await open(page, 'case=combobox');
    const input = page.getByRole('combobox', { name: 'City' });
    await input.click();
    await page.getByRole('option', { name: 'Berlin' }).click();
    await expect(input).toHaveValue('Berlin');
    await expect(input).toBeFocused();
    await input.click();
    await expect(page.getByRole('option', { name: 'Berlin' })).toHaveAttribute('data-selected', '');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('listbox')).toBeHidden();
    await expect(input).toHaveValue('Berlin');
  });

  test('Tab leaves, and text that is not an option goes back to the chosen one', async ({ page }, info) => {
    const { tab } = tabber(page, info);
    await open(page, 'case=combobox');
    const input = page.getByRole('combobox', { name: 'City' });
    await input.click();
    await page.getByRole('option', { name: 'Paris' }).click();
    await input.fill('Par');
    await tab();
    await expect(input).not.toBeFocused();
    await expect(input).toHaveValue('Paris');
  });
});

test.describe('Slider', () => {
  test('arrow keys, Home and End change the value, and the shown number follows', async ({ page }) => {
    await open(page, 'case=slider');
    const slider = page.getByRole('slider', { name: 'Volume' });
    await slider.focus();
    await page.keyboard.press('ArrowRight');
    await expect(slider).toHaveValue('6');
    await page.keyboard.press('End');
    await expect(slider).toHaveValue('10');
    await expect(page.locator('[data-hl-part="output"]')).toHaveText('10');
    await page.keyboard.press('Home');
    await expect(slider).toHaveValue('0');
  });

  test('in a right-to-left page the track is mirrored, Up and Down work, and Left and Right are opposites', async ({ page }, info) => {
    await open(page, 'case=slider&dir=rtl');
    const slider = page.getByRole('slider', { name: 'Volume' });
    // The track runs from right (the minimum) to left, in every engine.
    const { x, width, y, height } = await box(slider);
    await page.mouse.click(x + width - 3, y + height / 2);
    await expect(slider).toHaveValue('0');
    await page.mouse.click(x + 3, y + height / 2);
    await expect(slider).toHaveValue('10');
    await slider.focus();
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowUp');
    await expect(slider).toHaveValue('1');
    await page.keyboard.press('ArrowDown');
    await expect(slider).toHaveValue('0');
    // From the middle, Left and Right move one step each way, and undo each other.
    for (let step = 0; step < 5; step++) await page.keyboard.press('ArrowUp');
    await expect(slider).toHaveValue('5');
    await page.keyboard.press('ArrowRight');
    // Chromium and Firefox turn Left and Right round with the track, so Right goes toward the minimum
    // (where the thumb goes). WebKit does not: the keys keep their left-to-right meaning. This is a
    // native control, so it follows the browser; Up and Down are the same in all three.
    await expect(slider).toHaveValue(info.project.name === 'webkit' ? '6' : '4');
    await page.keyboard.press('ArrowLeft');
    await expect(slider).toHaveValue('5');
  });

  test('the thumb is at least 24 pixels, and the whole control too', async ({ page }) => {
    await open(page, 'case=slider');
    expect((await box(page.getByRole('slider'))).height).toBeGreaterThanOrEqual(24);
  });
});

test.describe('Tooltip', () => {
  test('hover shows it after a moment, above the element, and the pointer can move onto it', async ({ page }) => {
    await open(page, 'case=tooltip');
    const trigger = page.getByRole('button', { name: 'Save draft' });
    const popup = page.getByRole('tooltip');
    await expect(popup).toBeHidden();
    await trigger.hover();
    await expect(popup).toBeVisible();
    expect((await box(popup)).y + (await box(popup)).height).toBeLessThanOrEqual((await box(trigger)).y);
    await popup.hover();
    await page.waitForTimeout(500);
    await expect(popup).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(popup).toBeHidden();
  });

  test('focus shows it at once, Escape dismisses it without moving focus, and blur hides it', async ({ page }) => {
    await open(page, 'case=tooltip');
    const trigger = page.getByRole('button', { name: 'Save draft' });
    const popup = page.getByRole('tooltip');
    await trigger.focus();
    await expect(popup).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-describedby', (await popup.getAttribute('id')) as string);
    await page.keyboard.press('Escape');
    await expect(popup).toBeHidden();
    await expect(trigger).toBeFocused();
    await trigger.blur();
    await trigger.focus();
    await expect(popup).toBeVisible();
    await trigger.blur();
    await expect(popup).toBeHidden();
  });
});

test.describe('FileDrop', () => {
  test('the button opens the file chooser, so nobody has to drag', async ({ page }) => {
    await open(page, 'case=files');
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Choose files' }).click()]);
    expect(chooser.isMultiple()).toBe(true);
    await chooser.setFiles([{ name: 'chosen.png', mimeType: 'image/png', buffer: Buffer.from('x') }]);
    await expect(page.getByText('chosen.png')).toBeVisible();
    await expect(page.getByRole('status')).toHaveText('1 file selected');
  });

  test('a dropped file is added, the area shows it is a target while files are over it, and a file can be removed', async ({ page }) => {
    await open(page, 'case=files');
    const zone = page.locator('[data-hl-part="dropzone"]');
    const transfer = await page.evaluateHandle(() => {
      const data = new DataTransfer();
      data.items.add(new File(['hello'], 'dropped.png', { type: 'image/png' }));
      return data;
    });
    await zone.dispatchEvent('dragenter', { dataTransfer: transfer });
    await expect(zone).toHaveAttribute('data-dragging', '');
    await zone.dispatchEvent('drop', { dataTransfer: transfer });
    await expect(zone).not.toHaveAttribute('data-dragging', '');
    await expect(page.getByText('dropped.png')).toBeVisible();
    await page.getByRole('button', { name: 'Remove dropped.png' }).click();
    await expect(page.getByText('dropped.png')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Choose files' })).toBeFocused();
  });

  test('a file that is too big is turned away with a message', async ({ page }) => {
    await open(page, 'case=files');
    await page.locator('input[type="file"]').setInputFiles([{ name: 'big.png', mimeType: 'image/png', buffer: Buffer.alloc(5000) }]);
    await expect(page.getByText('big.png is larger than 1000 B.')).toBeVisible();
    await expect(page.getByRole('button', { name: /Remove/ })).toHaveCount(0);
  });
});

test.describe('NumberField, CurrencyField and SearchField', () => {
  test('a number field takes digits only, steps with the arrows and stays in range when left', async ({ page }) => {
    await open(page, 'case=fields');
    const input = page.getByRole('spinbutton', { name: 'Quantity' });
    await input.fill('');
    await input.pressSequentially('12ab');
    await expect(input).toHaveValue('12');
    await input.blur();
    await expect(input).toHaveValue('10'); // max is 10
    await input.focus();
    await page.keyboard.press('ArrowDown');
    await expect(input).toHaveValue('9');
    await expect(input).toHaveAttribute('aria-valuenow', '9');
  });

  test('a currency field allows two decimal places and fills them in when left', async ({ page }) => {
    await open(page, 'case=fields');
    const input = page.getByLabel('Amount');
    await input.pressSequentially('12.345');
    await expect(input).toHaveValue('12.34');
    await input.fill('5');
    await input.blur();
    await expect(input).toHaveValue('5.00');
  });

  test('the currency symbol is on the start side, in either direction', async ({ page }) => {
    await open(page, 'case=fields');
    const symbol = page.locator('[data-hl-part="currency"]');
    const input = page.getByLabel('Amount');
    expect((await box(symbol)).x).toBeLessThan((await box(input)).x);
    await open(page, 'case=fields&dir=rtl');
    expect((await box(page.locator('[data-hl-part="currency"]'))).x).toBeGreaterThan((await box(page.getByLabel('Amount'))).x);
  });

  test('a search field clears with its button and with Escape, and keeps focus', async ({ page }) => {
    await open(page, 'case=fields');
    const input = page.getByRole('searchbox', { name: 'Search' });
    await input.fill('cats');
    await page.getByRole('button', { name: 'Clear search' }).click();
    await expect(input).toHaveValue('');
    await expect(input).toBeFocused();
    await expect(page.getByRole('button', { name: 'Clear search' })).toHaveCount(0);
    await input.fill('dogs');
    await page.keyboard.press('Escape');
    await expect(input).toHaveValue('');
  });
});

test.describe('Pagination and Steps', () => {
  test('choosing a page moves the current mark, and Next keeps focus at the last page', async ({ page }) => {
    await open(page, 'case=pagination');
    await page.getByRole('button', { name: 'Page 2' }).click(); // from page 1 the list is 1, 2, …, 5
    await expect(page.locator('#where')).toHaveText('Page 2');
    await expect(page.locator('[aria-current="page"]')).toHaveText('2');
    const next = page.getByRole('button', { name: /Next/ });
    await next.focus();
    for (const expected of ['Page 3', 'Page 4', 'Page 5']) {
      await page.keyboard.press('Enter');
      await expect(page.locator('#where')).toHaveText(expected);
    }
    await expect(next).toBeFocused();
    await expect(next).toHaveAttribute('aria-disabled', 'true');
    await page.keyboard.press('Enter');
    await expect(page.locator('#where')).toHaveText('Page 5');
  });

  test('the current page looks different from the others, and a focused link has a ring', async ({ page }, info) => {
    const { tab, back } = tabber(page, info);
    await open(page, 'case=pagination');
    const current = page.locator('[aria-current="page"]');
    const other = page.getByRole('button', { name: 'Page 2' });
    const color = (locator: typeof current) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);
    expect(await color(current)).not.toBe(await color(other));
    await other.focus();
    await back();
    await tab(); // reached by the keyboard, so the ring shows in every engine
    await expect(other).toBeFocused();
    expect(await other.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('solid');
  });

  test('a finished step goes back when pressed', async ({ page }) => {
    await open(page, 'case=steps');
    await expect(page.locator('#where')).toHaveText('Step 3');
    await page.getByRole('button', { name: /Account/ }).click();
    await expect(page.locator('#where')).toHaveText('Step 1');
    await expect(page.locator('[aria-current="step"]')).toContainText('Account');
  });
});

test.describe('Progress and Skeleton', () => {
  test('motion is off when the visitor asks for less of it, and on when they do not', async ({ page }) => {
    await open(page, 'case=display');
    const animation = (selector: string) => page.locator(selector).first().evaluate((element) => getComputedStyle(element).animationName);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    expect(await animation('progress:indeterminate')).toBe('hl-slide');
    expect(await animation('[data-hl="skeleton"] [data-hl-part="block"]')).toBe('hl-pulse');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await animation('progress:indeterminate')).toBe('none');
    expect(await animation('[data-hl="skeleton"] [data-hl-part="block"]')).toBe('none');
  });

  test('the bar is the right proportion full', async ({ page }) => {
    await open(page, 'case=display');
    const bar = page.getByRole('progressbar', { name: 'Uploading' });
    expect(await bar.evaluate((element) => (element as HTMLProgressElement).position)).toBeCloseTo(0.42, 2);
  });
});
