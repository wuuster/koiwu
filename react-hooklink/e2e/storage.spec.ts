import { expect, test, type Page } from '@playwright/test';

declare global {
  interface Window {
    refuseStorage(on: boolean): void;
  }
}

// Lets a test refuse access to localStorage itself, as some browsers do under
// their privacy settings, and allow it again. While refused, saving to a storage
// already in hand fails too, as it does when the storage is full.
const canRefuseStorage = (page: Page) =>
  page.addInitScript(() => {
    let owner: object | null = window;
    while (owner && !Object.getOwnPropertyDescriptor(owner, 'localStorage')) {
      owner = Object.getPrototypeOf(owner) as object | null;
    }
    const original = Object.getOwnPropertyDescriptor(owner!, 'localStorage')!;
    let refused = false;
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        if (refused) throw new DOMException('denied', 'SecurityError');
        return original.get!.call(window) as Storage;
      },
    });
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
      if (refused) throw new DOMException('full', 'QuotaExceededError');
      setItem.call(this, key, value);
    };
    Object.defineProperty(window, 'refuseStorage', { value: (on: boolean) => (refused = on) });
  });
const refuseStorage = (page: Page, on: boolean) => page.evaluate((value) => window.refuseStorage(value), on);

test('keeps a value across a reload', async ({ page }) => {
  await page.goto('/?case=storage');
  await page.getByRole('button', { name: 'add' }).click();
  await page.getByRole('button', { name: 'add' }).click();
  await page.reload();

  await expect(page.locator('#value')).toHaveText('2');
});

test('picks up a change made in another tab', async ({ page, context }) => {
  await page.goto('/?case=storage');
  const other = await context.newPage();
  await other.goto('/?case=storage');

  await other.getByRole('button', { name: 'add' }).click();

  await expect(page.locator('#value')).toHaveText('1');
});

test('does not bring back a value that was forgotten once storage works again', async ({ page }) => {
  await canRefuseStorage(page);
  await page.goto('/?case=storage');
  const value = page.locator('#value');

  await refuseStorage(page, true);
  await page.getByRole('button', { name: 'add' }).click();
  await expect(value).toHaveText('1');

  await refuseStorage(page, false);
  await page.getByRole('button', { name: 'forget' }).click();
  await expect(value).toHaveText('0');

  // It cannot be read now, so nothing from before may show.
  await refuseStorage(page, true);
  await page.getByRole('button', { name: 'add' }).click();
  await expect(value).toHaveText('1');
});

test('keeps the value in memory where storage is blocked', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?case=sandbox&inner=storage');
  const frame = page.frameLocator('iframe');

  await frame.getByRole('button', { name: 'add' }).click();

  await expect(frame.locator('#value')).toHaveText('1');
  expect(errors).toEqual([]);
});

test('treats a storage passed in as the one the hook opens, when the browser refuses it', async ({ page }) => {
  await canRefuseStorage(page);
  await page.goto('/?case=explicit');
  const named = page.locator('#named');
  const plain = page.locator('#plain');

  await refuseStorage(page, true);
  await page.getByRole('button', { name: 'save' }).click();
  await expect(named).toHaveText('draft');
  await expect(plain).toHaveText('draft');

  await refuseStorage(page, false);
  await page.getByRole('button', { name: 'forget' }).click();
  await expect(named).toHaveText('empty');
  await expect(plain).toHaveText('empty');

  // Refused again, so nothing from before may show.
  await refuseStorage(page, true);
  await page.getByRole('button', { name: 'append' }).click();
  await expect(named).toHaveText('empty!');
  await expect(plain).toHaveText('empty!');
});
