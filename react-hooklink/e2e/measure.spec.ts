import { expect, test } from '@playwright/test';

test('measures an element with its border, in either writing direction', async ({ page }) => {
  await page.goto('/?case=measure');

  await expect(page.locator('#across')).toHaveText('230x80');
  await expect(page.locator('#down')).toHaveText('60x120');
});

test('follows the scroll position of the page and of an element', async ({ page }) => {
  await page.goto('/?case=measure');

  await page.evaluate(() => window.scrollTo(0, 500));
  await expect(page.locator('#page-scroll')).toHaveText('0,500');

  await page.locator('#box').evaluate((box) => box.scrollTo(30, 40));
  await expect(page.locator('#box-scroll')).toHaveText('30,40');
});
