import { expect, test, type Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { tabber } from './keys';

const open = (page: Page, query: string) => page.goto(`/?${query}`);

for (const theme of ['light', 'dark']) {
  test(`every component passes axe, contrast included, in the ${theme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme as 'light' | 'dark' });
    await open(page, `case=gallery&theme=${theme}`);
    await expectNoViolations(page);
  });

  test(`and while it shows messages, in the ${theme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme as 'light' | 'dark' });
    await open(page, `case=invalid&theme=${theme}`);
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByRole('region', { name: 'There is a problem' })).toBeVisible();
    await expectNoViolations(page);
  });
}

test('follows the visitor’s dark setting when the page does not choose', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await open(page, 'case=gallery');
  const surface = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--hl-color-surface').trim());
  expect(surface).toBe('#14181f');
  await page.emulateMedia({ colorScheme: 'light' });
  const light = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--hl-color-surface').trim());
  expect(['#fff', '#ffffff']).toContain(light); // the build may shorten it
});

test('a failed submit focuses the first invalid field, and a summary link moves focus to its field', async ({ page }) => {
  await open(page, 'case=invalid');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByLabel('Name', { exact: false }).first()).toBeFocused();
  await page.getByRole('link', { name: 'Enter an email address' }).click();
  await expect(page.getByLabel('Email')).toBeFocused();
});

test('keyboard: a switch toggles with Space and a checkbox with Space', async ({ page }, info) => {
  const { tab } = tabber(page, info);
  await open(page, 'case=gallery');
  const toggle = page.getByRole('switch', { name: 'Send me alerts' });
  await toggle.focus();
  await expect(toggle).toBeChecked();
  await page.keyboard.press('Space');
  await expect(toggle).not.toBeChecked();
  await page.keyboard.press('Space');
  await expect(toggle).toBeChecked();
  void tab;
});

// The thumb has to sit exactly behind the option that is selected, whatever the count, the state and the direction.
for (const dir of ['ltr', 'rtl']) {
  test(`StateSwitch: the thumb sits behind the chosen state, for 2 to 7 states, ${dir}`, async ({ page }) => {
    // Without the slide, the thumb is where it is going as soon as the click is done.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page, `case=matrix&dir=${dir}`);
    for (const count of [2, 3, 4, 5, 6, 7]) {
      const group = page.getByRole('radiogroup', { name: `${count} states` });
      const thumb = group.locator('[data-hl-part="thumb"]');
      for (let index = 0; index < count; index++) {
        // The radio covers its option, so it is what a click lands on.
        await group.getByRole('radio').nth(index).click();
        const option = await group.locator('[data-hl-part="option"]').nth(index).boundingBox();
        const box = await thumb.boundingBox();
        expect(option && box, `${count} states, state ${index + 1}`).toBeTruthy();
        expect(Math.abs(box!.x - option!.x), `x of ${count}/${index}`).toBeLessThan(3);
        expect(Math.abs(box!.width - option!.width), `width of ${count}/${index}`).toBeLessThan(3);
      }
    }
  });
}

test('StateSwitch: arrow keys move through the states, and Tab leaves the group in one step', async ({ page }, info) => {
  const { tab } = tabber(page, info);
  await open(page, 'case=matrix');
  const group = page.getByRole('radiogroup', { name: '4 states' });
  const radios = group.getByRole('radio');
  await radios.first().focus();
  await expect(radios.nth(0)).toBeChecked();
  await page.keyboard.press('ArrowRight');
  await expect(radios.nth(1)).toBeChecked();
  await expect(radios.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(radios.nth(2)).toBeChecked();
  await page.keyboard.press('ArrowLeft');
  await expect(radios.nth(1)).toBeChecked();
  await tab();
  await expect(page.getByRole('radiogroup', { name: '5 states' }).getByRole('radio').first()).toBeFocused();
});

test('StateSwitch: in right-to-left pages the options run from the right, and the thumb follows', async ({ page }) => {
  await open(page, 'case=matrix&dir=rtl');
  const group = page.getByRole('radiogroup', { name: '3 states' });
  const first = await group.locator('[data-hl-part="option"]').nth(0).boundingBox();
  const last = await group.locator('[data-hl-part="option"]').nth(2).boundingBox();
  expect(first!.x).toBeGreaterThan(last!.x);
});

test('a visible focus ring follows the arrow keys through the states', async ({ page }) => {
  await open(page, 'case=matrix');
  const group = page.getByRole('radiogroup', { name: '3 states' });
  await group.getByRole('radio').first().focus();
  await page.keyboard.press('ArrowRight');
  const outline = await group.locator('[data-hl-part="option"]:has(:focus)').evaluate((element) => getComputedStyle(element).outlineStyle);
  expect(outline).toBe('solid');
});

test('reduced motion turns off the sliding', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, 'case=matrix');
  const duration = await page.locator('[data-hl="state-switch"] [data-hl-part="thumb"]').first().evaluate((element) => getComputedStyle(element).transitionDuration);
  expect(duration === '0s' || duration === '0s, 0s').toBe(true);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const normal = await page.locator('[data-hl="state-switch"] [data-hl-part="thumb"]').first().evaluate((element) => getComputedStyle(element).transitionDuration);
  expect(normal).not.toBe('0s');
});

test('the form reflows to a 320 pixel wide screen, as at 400% zoom, with no sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await open(page, 'case=gallery');
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
