import { expect, test } from '@playwright/test';
import { expectNoViolations } from './axe';
import { tabber } from './keys';

// HL-34: only radio buttons with the same, non-empty name are one group.
test('visits radio buttons without a name one by one, and wraps after the last', async ({ page }, info) => {
  const { tab, back } = tabber(page, info);
  await page.goto('/?case=radios');
  await expect(page.locator('#first')).toBeFocused();

  // A named group is one stop, its checked button. Each unnamed radio is a stop of its own.
  await tab();
  await expect(page.locator('#large')).toBeFocused();
  await tab();
  await expect(page.locator('#one')).toBeFocused();
  await tab();
  await expect(page.locator('#two')).toBeFocused();
  await tab();
  await expect(page.locator('#first')).toBeFocused();

  await back();
  await expect(page.locator('#two')).toBeFocused();
  await back();
  await expect(page.locator('#one')).toBeFocused();
  await expectNoViolations(page);
});
