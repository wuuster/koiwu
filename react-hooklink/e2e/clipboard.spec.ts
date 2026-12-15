import { expect, test } from '@playwright/test';

test('copies from a click', async ({ page, context, browserName }) => {
  // Only Chromium lets a test grant itself the right to read the clipboard back.
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  }
  await page.goto('/?case=clipboard');

  await page.getByRole('button', { name: 'copy' }).click();

  await expect(page.locator('#state')).toHaveText('copied');
  if (browserName === 'chromium') {
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      'copied by a hooklink test',
    );
  }
});
