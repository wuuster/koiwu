import { expect, test } from '@playwright/test';

// Scrolling needs a real layout, which the unit tests do not have.
test('follows a growing answer, stays put once the reader scrolls up, and returns when asked', async ({ page }) => {
  await page.goto('/');
  const list = page.getByRole('region', { name: 'Conversation' });
  const fromEnd = () => list.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);
  const top = () => list.evaluate((el) => el.scrollTop);
  const more = page.getByRole('button', { name: 'More' });

  await more.click();
  await expect(list).toContainText('Line 40 of the answer.');
  await expect.poll(fromEnd).toBeLessThan(2);

  await list.hover();
  await page.mouse.wheel(0, -600);
  const latest = page.getByRole('button', { name: 'Jump to latest' });
  await expect(latest).toBeVisible();
  // Wait for the wheel's scrolling to finish before noting where the reader is.
  let at = -1;
  await expect.poll(async () => at === (at = await top())).toBe(true);
  await more.click();
  await expect(list).toContainText('Line 50 of the answer.');
  expect(await top()).toBe(at);

  await latest.click();
  await expect.poll(fromEnd).toBeLessThan(2);
  await expect(list).toBeFocused();
  await expect(latest).toBeHidden();
});
