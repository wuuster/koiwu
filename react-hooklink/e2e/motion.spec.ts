import { expect, test } from '@playwright/test';
import { expectNoViolations } from './axe';

test.describe('when the system asks for less motion', () => {
  test.use({ reducedMotion: 'reduce' });

  test('is true', async ({ page }) => {
    await page.goto('/?case=motion');

    await expect(page.locator('#reduced')).toHaveText('true');
    await expectNoViolations(page);
  });
});

test.describe('when it does not', () => {
  test.use({ reducedMotion: 'no-preference' });

  test('is false, and follows a change while the page is open', async ({ page }) => {
    await page.goto('/?case=motion');
    await expect(page.locator('#reduced')).toHaveText('false');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await expect(page.locator('#reduced')).toHaveText('true');

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await expect(page.locator('#reduced')).toHaveText('false');
  });
});
