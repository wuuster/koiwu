import { expect, test, type Locator } from '@playwright/test';

/** Whether the element's scroll position stays the same for `ms`. */
const stillFor = (list: Locator, ms: number) =>
  list.evaluate((el, wait) => new Promise<boolean>((done) => {
    const from = el.scrollTop;
    setTimeout(() => done(el.scrollTop === from), wait);
  }), ms);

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
  // The button shows as soon as the wheel turns, and the scroll itself is animated: wait until the list has
  // left the end and then held still, or a slow machine records a position it is only passing through.
  await expect.poll(fromEnd).toBeGreaterThan(100);
  await expect.poll(() => stillFor(list, 500), { timeout: 10_000 }).toBe(true);
  const at = await top();
  await more.click();
  await expect(list).toContainText('Line 50 of the answer.');
  expect(await top()).toBe(at);

  await latest.click();
  await expect.poll(fromEnd).toBeLessThan(2);
  await expect(list).toBeFocused();
  await expect(latest).toBeHidden();
});

// Each way of giving the list a height has to leave it scrolling inside itself.
for (const layout of ['grid', 'column', 'row', 'block']) {
  test(`scrolls inside its own box in a ${layout} layout`, async ({ page }) => {
    await page.goto(`/?layout=${layout}`);
    const list = page.getByRole('region', { name: 'Conversation' });
    await expect.poll(() => list.evaluate((el) => el.clientHeight)).toBeLessThanOrEqual(300);
    expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await expect.poll(() => list.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight)).toBeLessThan(2);
    if (layout === 'column') await expect(page.getByRole('textbox', { name: 'Message' })).toBeInViewport();
  });
}

test('keeps up with rapid updates, lets go for the keyboard mid-stream and sticks again at the end', async ({ page }) => {
  await page.goto('/');
  const list = page.getByRole('region', { name: 'Conversation' });
  const fromEnd = () => list.evaluate((el) => el.scrollHeight - el.scrollTop - el.clientHeight);
  const stream = page.getByRole('button', { name: 'Stream' });

  await stream.click();
  await expect(list).toContainText('Line 70 of the answer.');
  await expect.poll(fromEnd).toBeLessThan(2);

  await stream.click();
  await list.focus();
  await page.keyboard.press('Home');
  await expect(page.getByRole('button', { name: 'Jump to latest' })).toBeVisible();
  await expect(list).toContainText('Line 110 of the answer.');
  expect(await list.evaluate((el) => el.scrollTop)).toBeLessThan(50);

  // Returning by hand, without the button, follows again.
  await page.keyboard.press('End');
  await expect(page.getByRole('button', { name: 'Jump to latest' })).toBeHidden();
  await stream.click();
  await expect(list).toContainText('Line 150 of the answer.');
  await expect.poll(fromEnd).toBeLessThan(2);
});

test('returns by keyboard and keeps focus', async ({ page }) => {
  await page.goto('/');
  const list = page.getByRole('region', { name: 'Conversation' });
  await list.focus();
  await page.keyboard.press('Home');
  const latest = page.getByRole('button', { name: 'Jump to latest' });
  // Keyboard scrolling is animated: wait for it to finish before going back.
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeLessThan(2);
  await latest.focus();
  await page.keyboard.press('Enter');
  await expect(list).toBeFocused();
  await expect(latest).toBeHidden();
});
