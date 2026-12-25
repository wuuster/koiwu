import { expect, test } from '@playwright/test';

test('a focused Approve button does not approve the call that replaces its own', async ({ page }) => {
  await page.goto('/?approval');
  await page.getByRole('button', { name: 'Replace' }).click();
  const approve = page.getByRole('button', { name: 'Approve: send_email' });
  await approve.focus();
  await expect(page.getByText('second')).toBeVisible();
  await expect(page.getByRole('group')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.press('Space');
  await expect(page.getByText('Approved: nothing')).toBeVisible();
  // Read and then chosen, the new call is approved as usual.
  await approve.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByText('Approved: second')).toBeVisible();
});

test('a mouse press that began on one call does not approve the next', async ({ page }) => {
  await page.goto('/?approval');
  const approve = page.getByRole('button', { name: 'Approve: send_email' });
  await approve.hover();
  const box = (await approve.boundingBox())!;
  // Pressed on the first call, still held when the second takes its place.
  await page.getByRole('button', { name: 'Replace' }).dispatchEvent('click');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.getByText('second')).toBeVisible();
  await page.mouse.up();
  await expect(page.getByText('Approved: nothing')).toBeVisible();
  await approve.click();
  await expect(page.getByText('Approved: second')).toBeVisible();
});
