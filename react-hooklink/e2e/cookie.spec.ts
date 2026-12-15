import { expect, test } from '@playwright/test';

test('keeps a cookie across a reload, and removes it', async ({ page, context }) => {
  await page.goto('/?case=cookie');
  await page.getByRole('button', { name: 'keep' }).click();
  await page.reload();
  await expect(page.locator('#value')).toHaveText('kept; a=b');

  // A fraction of a second must not turn it into a cookie for this session only.
  const [cookie] = await context.cookies();
  const secondsLeft = cookie!.expires - Date.now() / 1000;
  expect(secondsLeft).toBeGreaterThan(60);
  expect(secondsLeft).toBeLessThanOrEqual(91);

  await page.getByRole('button', { name: 'remove' }).click();
  await expect(page.locator('#value')).toHaveText('none');
  expect(await context.cookies()).toEqual([]);
});

test('carries on where cookies are blocked', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?case=sandbox&inner=cookie');
  const frame = page.frameLocator('iframe');

  await frame.getByRole('button', { name: 'keep' }).click();

  await expect(frame.locator('#value')).toHaveText('none');
  expect(errors).toEqual([]);
});
