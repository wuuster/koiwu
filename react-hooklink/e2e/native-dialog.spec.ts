import { expect, test } from '@playwright/test';
import { expectNoViolations } from './axe';

test('announces inside a native modal dialog, whose regions exist before the first message', async ({
  page,
}) => {
  await page.goto('/?case=native-dialog');

  // Made when the hook mounted, so they were there before anything is said.
  await expect(page.locator('dialog [role=status]')).toHaveCount(1);
  await expect(page.locator('dialog [role=alert]')).toHaveCount(1);
  await expect(page.locator('body > [data-hooklink-live]')).toHaveCount(0);

  await page.locator('#open').click();
  await expect(page.getByRole('dialog', { name: 'Native' })).toBeVisible();
  await page.locator('#announce').click();
  await page.locator('#alert').click();

  await expect(page.locator('dialog [role=status]')).toHaveText('Hello from the dialog');
  await expect(page.locator('dialog [role=alert]')).toHaveText('Something went wrong');
  await expectNoViolations(page);

  await page.locator('#announce').click();
  // The same message again is a new node, so it is read again.
  await expect(page.locator('dialog [role=status] > *')).toHaveCount(2);

  await page.locator('#close').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
