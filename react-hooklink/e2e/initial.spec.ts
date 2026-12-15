import { expect, test } from '@playwright/test';

for (const by of ['storage', 'key']) {
  test(`the initial value survives a move to another ${by} that never finishes`, async ({ page }) => {
    await page.goto(`/?case=initial&by=${by}`);
    const first = await page.locator('#initial').textContent();

    await page.getByRole('button', { name: 'switch' }).click();
    await page.getByRole('button', { name: 'render again' }).click();
    await expect(page.locator('#renders')).toHaveText('1');

    await expect(page.locator('#initial')).toHaveText(first!);
  });
}
