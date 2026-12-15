import { expect, test, type Page } from '@playwright/test';
import { version } from 'react';

const events = (page: Page) => page.evaluate(() => window.events);
// What effects saw for the row being added. Anything but its own name is wrong.
const seenForNewRow = (all: string[]) => all.filter((event) => /^(layout|effect):b:/.test(event));

test('runs the React version under test, in production mode', async ({ page }) => {
  await page.goto('/?case=paused');

  await expect(page.locator('html')).toHaveAttribute('data-react', version);
});

test('a paused transition never pairs a new prop with old data', async ({ page }) => {
  await page.goto('/?case=paused');
  await page.getByRole('button', { name: 'switch' }).click();
  await expect(page.locator('#detail')).toHaveText('Bo');

  const all = await events(page);
  // React really did pause before it reached the part that reads the new row.
  expect(all).toContain('paused');
  expect(all.indexOf('paused')).toBeLessThan(all.findIndex((event) => event.startsWith('render:b:')));
  expect(seenForNewRow(all)).toEqual(['layout:b:Bo', 'effect:b:Bo']);
});

test('a click during the pause still sees what is on screen', async ({ page }) => {
  await page.goto('/?case=paused&click');
  await page.getByRole('button', { name: 'switch' }).click();
  await expect(page.locator('#detail')).toHaveText('Bo');
  await expect(page.locator('#count')).toHaveText('2');

  const all = await events(page);
  // The clicked component renders while the transition is unfinished.
  expect(all[all.indexOf('paused') + 1]).toBe('count:1:1');
  expect(seenForNewRow(all)).toEqual(['layout:b:Bo', 'effect:b:Bo']);
});

test('a transition that is still loading stays off the screen', async ({ page }) => {
  await page.goto('/?case=suspended');
  await page.getByRole('button', { name: 'switch' }).click();
  await page.getByRole('button', { name: 'render again' }).click();

  await expect(page.locator('#clicks')).toHaveText('1');
  await expect(page.locator('#consumer')).toHaveText('Ada');
  await expect(page.locator('#parent')).toHaveText('Ada');
});

test('a selector that throws never shows newer data beside the old screen', async ({ page }) => {
  await page.goto('/?case=suspended');
  await page.getByRole('button', { name: 'switch' }).click();
  await page.getByRole('button', { name: 'need newer data' }).click();

  // React recovers by rendering everything that is waiting, so both move together.
  await expect(page.locator('#consumer')).toHaveText('Bo');
  await expect(page.locator('#parent')).toHaveText('Bo');
});
