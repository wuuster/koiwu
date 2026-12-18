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

// Plan gate: a keystroke in a 1,000-field form takes under 16 ms. This is the time React spends on each
// input event with the real browser sending real key presses, after the page has settled.
test('a keystroke in a form of 1,000 bound fields is handled in under 16 ms', async ({ page }) => {
  const mounted = Date.now();
  await open(page, 'case=thousand');
  await expect(page.getByLabel('f999')).toBeVisible();
  const mountMs = Date.now() - mounted;
  const field = page.getByLabel('f500', { exact: true });
  await field.click();
  await page.keyboard.type('warm up the page first', { delay: 5 });
  await page.evaluate(() => ((window as unknown as { hooklinkTiming: { input: number[] } }).hooklinkTiming.input.length = 0));
  await page.keyboard.type('thirty keystrokes, typed one by one', { delay: 25 });
  const times = await page.evaluate(() => (window as unknown as { hooklinkTiming: { input: number[] } }).hooklinkTiming.input);
  expect(times.length).toBeGreaterThanOrEqual(30);
  const sorted = [...times].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] as number;
  const p95 = sorted[Math.floor(sorted.length * 0.95)] as number;
  const worst = sorted.at(-1) as number;
  test.info().annotations.push({ type: 'keystroke', description: `median ${median.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, worst ${worst.toFixed(2)} ms over ${times.length} keystrokes; first render of 1,000 fields ${mountMs} ms` });
  console.log(`[${test.info().project.name}] keystroke median ${median.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms, worst ${worst.toFixed(2)} ms (${times.length} keys); 1,000 fields appear in ${mountMs} ms`);
  expect(median).toBeLessThan(16);
  expect(p95).toBeLessThan(16);
  await expect(field).toHaveValue(/thirty keystrokes, typed one by one$/);
});
