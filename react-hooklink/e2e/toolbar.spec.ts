import { expect, test } from '@playwright/test';
import { expectNoViolations } from './axe';
import { tabber } from './keys';

test.beforeEach(async ({ page }) => {
  await page.goto('/?case=toolbar');
});

test('is one Tab stop, and the arrow keys move inside it, skipping what is disabled', async ({ page }, info) => {
  const { tab, back } = tabber(page, info);
  await page.locator('#before').focus();

  await tab();
  await expect(page.locator('#bold')).toBeFocused();
  // One Tab stop: the next Tab leaves the toolbar.
  await tab();
  await expect(page.locator('#between')).toBeFocused();
  await back();
  await expect(page.locator('#bold')).toBeFocused();

  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#italic')).toBeFocused();
  // Underline is disabled.
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#strike')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(page.locator('#bold')).toBeFocused();
  await page.keyboard.press('End');
  await expect(page.locator('#size')).toBeFocused();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#size')).toBeFocused();
  await expectNoViolations(page);
});

test('comes back to the item that was left, and leaves a text field its own arrow keys', async ({ page }, info) => {
  const { tab, back } = tabber(page, info);
  await page.locator('#strike').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#size')).toBeFocused();

  await page.keyboard.type('ab');
  await page.keyboard.press('ArrowLeft');
  // Still in the field, with the caret moved by the key.
  await expect(page.locator('#size')).toBeFocused();
  expect(await page.locator('#size').evaluate((input: HTMLInputElement) => input.selectionStart)).toBe(1);
  // Home and End belong to the field too. What they do to the caret depends on the system.
  await page.keyboard.press('Home');
  await page.keyboard.press('End');
  await expect(page.locator('#size')).toBeFocused();

  await tab();
  await expect(page.locator('#between')).toBeFocused();
  await back();
  await expect(page.locator('#size')).toBeFocused();
});

test('keeps an aria-disabled menu item in reach, and goes round', async ({ page }) => {
  await page.locator('#cut').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#cut')).toBeFocused();

  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#paste')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#delete')).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.locator('#cut')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('#delete')).toBeFocused();
});

test('skips aria-disabled items when asked to, including for the way in', async ({ page }) => {
  await expect(page.locator('#s-one')).toHaveAttribute('tabindex', '-1');
  await expect(page.locator('#s-two')).toHaveAttribute('tabindex', '0');

  await page.locator('#s-two').focus();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#s-three')).toBeFocused();
});

test('swaps the horizontal arrows in a right-to-left toolbar', async ({ page }) => {
  await page.locator('#r-one').focus();

  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#r-two')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#r-one')).toBeFocused();
});

// HL-33: a group must keep a way in by keyboard, whatever happens to its items.
test('keeps a way in when a style rule hides the first item as the window narrows', async ({ page }, info) => {
  const { tab } = tabber(page, info);
  // The Tab stop starts on the first item. A media query now hides it.
  await page.setViewportSize({ width: 400, height: 700 });
  await expect(page.locator('#n-two')).toHaveAttribute('tabindex', '0');

  await page.locator('#after').focus();
  await tab();
  await expect(page.locator('#n-two')).toBeFocused();
  // The hidden item is stepped over, in both directions.
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#n-three')).toBeFocused();
  await page.keyboard.press('Home');
  await expect(page.locator('#n-two')).toBeFocused();
});

test('keeps a way in when a script hides the item that Tab lands on', async ({ page }, info) => {
  const { tab } = tabber(page, info);
  await page.locator('#hide-first').click();
  await expect(page.locator('#n-two')).toHaveAttribute('tabindex', '0');

  await page.locator('#after').focus();
  await tab();

  await expect(page.locator('#n-two')).toBeFocused();
});

test('keeps a way in when the indices of the items change', async ({ page }, info) => {
  const { tab } = tabber(page, info);
  await page.locator('#renumber').click();
  await expect(page.locator('[aria-label=Narrow] [tabindex="0"]')).toHaveCount(1);

  await page.locator('#after').focus();
  await tab();

  await expect(page.locator('#n-one')).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#n-two')).toBeFocused();
  await expectNoViolations(page);
});

// HL-37: a group can start out in something hidden, with nothing inside it changing when that is shown.
test('finds a usable item when the panel it was hidden in is shown', async ({ page }, info) => {
  const { tab } = tabber(page, info);
  await page.locator('#reveal').click();
  await expect(page.locator('#p-two')).toHaveAttribute('tabindex', '0');

  await page.locator('#reveal').focus();
  await tab();

  // The first item is disabled, so Tab lands on the second.
  await expect(page.locator('#p-two')).toBeFocused();
  await expectNoViolations(page);
});

// HL-40: enabling a disabled fieldset around a group changes nothing inside the group.
test('finds a usable item when a disabled fieldset around the group is enabled', async ({ page }, info) => {
  const { tab } = tabber(page, info);
  await page.locator('#enable').click();
  await expect(page.locator('#f-two')).toHaveAttribute('tabindex', '0');

  await page.locator('#enable').focus();
  await tab();

  await expect(page.locator('#f-two')).toBeFocused();
  await expectNoViolations(page);
});
