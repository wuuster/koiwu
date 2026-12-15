import { expect, test, type Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { tabber } from './keys';

type Id = 'button' | 'input' | 'box';

const read = (page: Page, id: Id) =>
  page.evaluate((id) => {
    const element = document.getElementById(id)!;
    const state = JSON.parse(document.getElementById('state')!.textContent!) as Record<string, boolean>;
    return { hook: state[id], browser: element.matches(':focus-visible'), focused: document.activeElement === element };
  }, id);

// What the hook says has to be what the browser says, whatever the browser decides.
const agrees = (page: Page, id: Id) =>
  expect
    .poll(async () => {
      const { hook, browser } = await read(page, id);
      return hook === browser;
    })
    .toBe(true);

test.beforeEach(async ({ page }) => {
  await page.goto('/?case=focus-visible');
});

test('agrees with :focus-visible after a click, a key press and Tab', async ({ page }, info) => {
  const { tab, back } = tabber(page, info);
  await page.locator('#button').click();
  await agrees(page, 'button');

  // A key pressed while the button has focus. Browsers differ on what that does.
  await page.keyboard.press('ArrowDown');
  await agrees(page, 'button');

  await page.locator('#before').focus();
  await tab();
  await agrees(page, 'button');
  await tab();
  await agrees(page, 'button');
  await back();
  await agrees(page, 'button');
});

test('is true when Tab brings focus, and false again on blur', async ({ page }, info) => {
  const { tab } = tabber(page, info);
  await page.locator('#before').focus();
  await tab();

  await expect(page.locator('#button')).toBeFocused();
  await expect.poll(async () => (await read(page, 'button')).hook).toBe(true);

  await tab();
  await expect.poll(async () => (await read(page, 'button')).hook).toBe(false);
});

test('is true for a text field, however it was focused', async ({ page }) => {
  await page.locator('#input').click();

  await expect(page.locator('#input')).toBeFocused();
  await expect.poll(async () => (await read(page, 'input')).hook).toBe(true);
  await agrees(page, 'input');
});

test('agrees with the browser for an element that is only focusable', async ({ page }, info) => {
  const { tab, back } = tabber(page, info);
  await page.locator('#box').click();
  await agrees(page, 'box');

  await back();
  await tab();
  await agrees(page, 'box');
  await expectNoViolations(page);
});
