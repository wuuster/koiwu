import { expect, test, type Page } from '@playwright/test';
import { expectNoViolations } from './axe';

const open = async (page: Page, hash = '#studio') => {
  await page.goto(`/${hash}`);
  await expect(page.getByRole('heading', { name: 'Theme studio' })).toBeVisible();
  await page.locator('iframe').waitFor();
};
const frame = (page: Page) => page.frameLocator('iframe[title="Preview of the components"]');
const setColor = (page: Page, label: string, value: string) => page.getByLabel(label, { exact: true }).fill(value);

for (const scheme of ['light', 'dark'] as const) {
  test(`the studio passes axe in a ${scheme} page`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await open(page);
    await expectNoViolations(page);
  });
}

test('the preview is a sandboxed frame that cannot script, reach the page or load anything', async ({ page }) => {
  const finished: string[] = [];
  const failed = new Map<string, string>();
  page.on('requestfinished', (request) => finished.push(request.url()));
  page.on('requestfailed', (request) => failed.set(request.url(), request.failure()?.errorText ?? ''));
  await open(page, `#theme=${await hostile(page)}`);
  const iframe = page.locator('iframe[title="Preview of the components"]');
  await expect(iframe).toHaveAttribute('sandbox', '');
  // The raw CSS was in the link and has not been applied.
  await expect(page.getByRole('heading', { name: 'This link includes CSS' })).toBeVisible();
  const doc = await iframe.getAttribute('srcdoc');
  expect(doc).toContain("default-src 'none'");
  expect(doc).not.toContain('evil.test');
  await page.getByRole('button', { name: 'Apply this CSS to the preview' }).click();
  await page.waitForTimeout(300);
  // Nothing from outside was fetched. Where the browser reports why a load failed, it is the policy that stopped it.
  expect(finished.filter((url) => /evil\.test/.test(url))).toEqual([]);
  for (const [url, why] of failed) if (/evil\.test/.test(url) && test.info().project.name === 'chromium') expect(why.toLowerCase()).toContain('csp');
  // A script cannot run in the frame, and the frame cannot read this page.
  expect(await page.evaluate(() => (window as unknown as { pwned?: boolean }).pwned)).toBeUndefined();
  await expect(frame(page).getByRole('textbox', { name: 'Name' })).toBeVisible();
});

async function hostile(page: Page) {
  return page.evaluate(() => {
    const css = '@import url(https://evil.test/a.css); body { background: url(https://evil.test/p.png) } </style><script>parent.pwned=true</script>';
    const json = JSON.stringify({ v: 1, t: { '--hl-color-accent': '#6d28d9', '--hl-color-text': 'url(https://evil.test/x)' }, c: css });
    return btoa(json).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  });
}

test('changing a variable changes the preview and the CSS, and a share link brings it back', async ({ page }) => {
  await open(page);
  await setColor(page, 'Accent', '#6d28d9');
  await expect(page.locator('pre').first()).toContainText('--hl-color-accent: #6d28d9;');
  const button = frame(page).getByRole('button', { name: 'Save' });
  await expect.poll(() => button.evaluate((el) => getComputedStyle(el).backgroundColor)).toBe('rgb(109, 40, 217)');
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await page.getByRole('button', { name: 'Copy share link' }).click();
  const link = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  test.skip(link === null, 'this browser does not allow reading the clipboard in tests');
  await page.goto(link!);
  await expect(page.getByLabel('Accent', { exact: true })).toHaveValue('#6d28d9');
});

test('a link that is not ours is ignored, with a message', async ({ page }) => {
  await open(page, '#theme=not-ours');
  await expect(page.getByRole('alert')).toContainText('ignored');
});

test('the contrast check says when a pair is too close, in words', async ({ page }) => {
  await open(page);
  await setColor(page, 'Text', '#fefefe');
  await expect(page.getByText(/Text on surface: .* is below the 4.5:1/)).toBeVisible();
});

test('works right to left and at 400% zoom without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 256 }); // 1280 by 1024 at 400%
  await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await page.evaluate(() => (document.documentElement.dir = 'rtl'));
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  await expectNoViolations(page);
});
