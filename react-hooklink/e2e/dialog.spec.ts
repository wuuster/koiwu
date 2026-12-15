import { expect, test, type Page } from '@playwright/test';
import { expectNoViolations } from './axe';
import { tabber } from './keys';

const open = (page: Page, search = '') => page.goto(`/?case=dialog${search}`);
const inside = (page: Page, id: string) =>
  page.evaluate((id) => document.getElementById(id)?.contains(document.activeElement) ?? false, id);
const inertCount = (page: Page) => page.evaluate(() => document.querySelectorAll('[inert]').length);

test('opens from the keyboard, keeps Tab inside, and returns focus on Escape', async ({ page }, info) => {
  const { tab, back } = tabber(page, info);
  await open(page);
  await page.locator('#open').focus();
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: 'First' });
  await expect(dialog).toBeVisible();
  // A field with autoFocus took focus while the dialog opened.
  await expect(page.getByLabel('Name')).toBeFocused();

  for (let i = 0; i < 12; i++) {
    await tab();
    expect(await inside(page, 'first')).toBe(true);
  }
  for (let i = 0; i < 12; i++) {
    await back();
    expect(await inside(page, 'first')).toBe(true);
  }
  await expectNoViolations(page);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.locator('#open')).toBeFocused();
});

test('returns focus to the button after a click, in browsers that do not focus a clicked button', async ({
  page,
}) => {
  await open(page);

  await page.locator('#open').click();
  await expect(page.getByLabel('Name')).toBeFocused();
  await page.locator('#close-first').click();

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#open')).toBeFocused();
});

test('returns focus to what had it when the dialog opens long after the press', async ({ page }) => {
  await open(page);
  // The press is forgotten by the time the dialog opens, and an autoFocus field takes focus.
  await page.locator('#open-later').focus();
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Name')).toBeFocused();

  await page.keyboard.press('Escape');

  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#open-later')).toBeFocused();
});

test('wraps Tab at both ends', async ({ page }, info) => {
  const { tab, back } = tabber(page, info);
  await open(page);
  await page.locator('#open').click();
  await expect(page.getByLabel('Name')).toBeFocused();

  // Name, Remove me, Announce, Open second, Close first.
  await back();
  await expect(page.locator('#close-first')).toBeFocused();
  await tab();
  await expect(page.getByLabel('Name')).toBeFocused();
});

test('makes the page behind it unreachable, except what announces', async ({ page }) => {
  await open(page);
  await page.locator('#open').click();
  await expect(page.getByRole('dialog')).toBeVisible();

  for (const id of ['before', 'open', 'link', 'after']) {
    // Nothing is at the point where the element is, and a script cannot focus it.
    const reachable = await page.evaluate((id) => {
      const element = document.getElementById(id)!;
      const box = element.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      element.focus();
      return hit === element || document.activeElement === element;
    }, id);
    expect(reachable, `#${id} is reachable`).toBe(false);
  }
  expect(await page.evaluate(() => document.querySelector('[data-hooklink-live]')?.closest('[inert]'))).toBeNull();
  expect(await inside(page, 'first')).toBe(true);

  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await inertCount(page)).toBe(0);
});

for (const direction of ['ltr', 'rtl']) {
  test(`stops the page scrolling without moving it (${direction})`, async ({ page }, info) => {
    await open(page, `&dir=${direction}`);
    const measure = () =>
      page.evaluate(() => {
        const main = document.querySelector('main')!.getBoundingClientRect();
        return {
          left: main.left,
          width: main.width,
          scrollbar: innerWidth - document.documentElement.clientWidth,
          overflow: [getComputedStyle(document.documentElement).overflow, getComputedStyle(document.body).overflow],
          scrollY: Math.round(scrollY),
        };
      });
    const wheel = async () => {
      await page.mouse.move(200, 200);
      await page.mouse.wheel(0, 400);
      await page.waitForTimeout(150);
      return Math.round(await page.evaluate(() => scrollY));
    };
    const before = await measure();
    info.annotations.push({ type: 'scrollbar width', description: `${before.scrollbar}px` });

    // Control: the page scrolls with the wheel when nothing is locked.
    expect(await wheel()).toBeGreaterThan(0);
    await page.evaluate(() => scrollTo(0, 0));

    await page.locator('#open').click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const during = await measure();

    expect(during.overflow).toEqual(['hidden', 'hidden']);
    // What the scrollbar took is given back, so nothing moves or resizes.
    expect(during.left).toBe(before.left);
    expect(during.width).toBe(before.width);
    expect(await wheel()).toBe(0);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    const after = await measure();
    expect(after.overflow).toEqual(before.overflow);
    expect(after.left).toBe(before.left);
    expect(after.width).toBe(before.width);
    expect(await page.evaluate(() => [document.body.style.cssText, document.documentElement.style.cssText])).toEqual([
      '',
      '',
    ]);
  });
}

test('moves focus to a neighbour when the focused element is removed', async ({ page }) => {
  await open(page);
  await page.locator('#open').click();
  await page.locator('#remove').focus();

  await page.keyboard.press('Enter');

  await expect(page.locator('#remove')).toHaveCount(0);
  // It is neither lost to the page nor sent back to the top.
  await expect(page.locator('#announce')).toBeFocused();
});

test('announces from inside the modal', async ({ page }) => {
  await open(page);
  await page.locator('#open').click();
  await expect(page.locator('[role=status]')).toHaveCount(1);
  await expect(page.locator('[role=status] > *')).toHaveCount(0);

  await page.locator('#announce').click();

  await expect(page.locator('[role=status]')).toHaveText('Saved');
  await expectNoViolations(page);
});

test('keeps the newest modal in charge, and lets either close first', async ({ page }, info) => {
  const { tab } = tabber(page, info);
  await open(page);
  await page.locator('#open').click();
  await page.locator('#open-second').click();
  await expect(page.getByRole('dialog', { name: 'Second' })).toBeVisible();
  await expect(page.getByLabel('Nickname')).toBeFocused();

  // The first modal is behind the second.
  expect(await page.locator('#first').evaluate((element) => element.hasAttribute('inert'))).toBe(true);
  for (let i = 0; i < 6; i++) {
    await tab();
    expect(await inside(page, 'second')).toBe(true);
  }
  await expectNoViolations(page);

  // Closing the newest hands control back to the first.
  await page.locator('#close-second').click();
  await expect(page.locator('#second')).toHaveCount(0);
  await expect(page.locator('#open-second')).toBeFocused();
  expect(await page.locator('#first').evaluate((element) => element.hasAttribute('inert'))).toBe(false);
  for (let i = 0; i < 6; i++) {
    await tab();
    expect(await inside(page, 'first')).toBe(true);
  }

  // The other order: the first goes while the second is still open.
  await page.locator('#open-second').click();
  await expect(page.locator('#second')).toBeVisible();
  await page.evaluate(() => (window as unknown as { closeFirst: () => void }).closeFirst());
  await expect(page.locator('#first')).toHaveCount(0);
  expect(await page.evaluate(() => document.querySelector('main')!.hasAttribute('inert'))).toBe(true);
  expect(await inside(page, 'second')).toBe(true);

  await page.evaluate(() => (window as unknown as { closeSecond: () => void }).closeSecond());
  await expect(page.locator('#second')).toHaveCount(0);
  expect(await inertCount(page)).toBe(0);
  expect(await page.evaluate(() => document.body.style.cssText)).toBe('');
});

// Calls one of the functions the page puts on `window` for tests.
const call = (page: Page, name: string, ...args: string[]) =>
  page.evaluate(
    ([fn, ...rest]) => (window as unknown as Record<string, (...rest: string[]) => void>)[fn!]!(...rest),
    [name, ...args],
  );

// HL-36: Escape belongs to the newest modal alone.
test('closes only the newest modal on Escape', async ({ page }) => {
  await open(page);
  await page.locator('#open').click();
  await page.locator('#open-second').click();
  await expect(page.locator('#second')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.locator('#second')).toHaveCount(0);
  await expect(page.locator('#first')).toBeVisible();
  await expect(page.locator('#open-second')).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(page.locator('#first')).toHaveCount(0);
  await expect(page.locator('#open')).toBeFocused();
  expect(await inertCount(page)).toBe(0);
});

// HL-31: changing what an older modal is told must not make it the newest again.
test('keeps the newest modal in charge when an older one changes its options', async ({ page }, info) => {
  const { tab } = tabber(page, info);
  await open(page);
  await page.locator('#open').click();
  await page.locator('#open-second').click();
  await expect(page.getByLabel('Nickname')).toBeFocused();

  await call(page, 'setKeep', '.menu');
  // Two frames: enough for the change to render and for its effects to run.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));

  await expect(page.getByLabel('Nickname')).toBeFocused();
  expect(await page.locator('#first').evaluate((element) => element.hasAttribute('inert'))).toBe(true);
  expect(await page.locator('#second').evaluate((element) => element.hasAttribute('inert'))).toBe(false);
  for (let i = 0; i < 4; i++) {
    await tab();
    expect(await inside(page, 'second')).toBe(true);
  }
});

// HL-32: each opening has its own origin, even when it follows the last close at once.
test('returns focus to where the user was when a modal opens again straight away', async ({ page }) => {
  await open(page);
  await page.locator('#open').click();
  await expect(page.locator('#first')).toBeVisible();
  // The page forgets a click one task later. A timer made now cannot fire before that one,
  // however busy the machine is, so after it the user is no longer "just clicking Open".
  await page.evaluate(() => new Promise((done) => setTimeout(done)));

  await call(page, 'reopenAt', '#after');
  await expect(page.locator('#first')).toBeVisible();
  await call(page, 'closeFirst');

  await expect(page.locator('#first')).toHaveCount(0);
  await expect(page.locator('#after')).toBeFocused();
});
