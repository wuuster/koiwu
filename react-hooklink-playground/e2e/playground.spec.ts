import { expect, test, type Page } from '@playwright/test';
import { expectNoViolations } from './axe';

const open = async (page: Page) => {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/#playground');
  await expect(page.getByRole('heading', { name: 'Data Playground' })).toBeVisible();
  return problems;
};
const sample = async (page: Page) => {
  await page.getByRole('button', { name: 'Try a sample of 5,000 rows' }).click();
  await expect(page.getByRole('grid', { name: 'Your data' })).toBeVisible();
  await page.getByRole('button', { name: 'Use every suggestion' }).click();
  await expect(page.getByRole('group', { name: 'Rows by city' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'amount over date' }).locator('[data-hl-part="line"]')).toBeAttached();
};

for (const scheme of ['light', 'dark'] as const) {
  test(`the playground passes axe in a ${scheme} page, empty and with data`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const problems = await open(page);
    await expectNoViolations(page);
    await sample(page);
    await expectNoViolations(page);
    expect(problems).toEqual([]);
  });
}

test('a file dropped in is read here: nothing leaves the page, and the charts follow the table', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.origin !== 'http://localhost:4200' && !request.url().startsWith('blob:') && !request.url().startsWith('data:')) outside.push(request.url());
    if (request.method() === 'POST') outside.push(`POST ${request.url()}`);
  });
  await open(page);
  await page.locator('input[type=file]').setInputFiles({ name: 'secret-customers.csv', mimeType: 'text/csv', buffer: Buffer.from('id,city,amount\n1,Oslo,5.5\n2,Lima,7.25\n3,Oslo,1.0\n') });
  await expect(page.getByRole('grid', { name: 'Your data' })).toBeVisible();
  await expect(page.locator('[data-hl-part="count"]')).toHaveText('3 rows');
  await page.getByRole('button', { name: 'Use every suggestion' }).click();
  await page.getByRole('group', { name: 'Rows by city' }).locator('[data-hl-part="hit"]').first().click();
  await expect(page.locator('[data-hl-part="count"]')).toHaveText(/\d of 3 rows/);
  expect(outside).toEqual([]);
  expect(await page.content()).not.toMatch(/googletagmanager|gtag|<script[^>]+src="https?:/);
});

test('View source shows code that names the real columns', async ({ page }) => {
  await open(page);
  await sample(page);
  await page.getByRole('button', { name: 'View source' }).click();
  const code = page.locator('#source-code');
  await expect(code).toContainText("amount: { type: 'decimal', scale: 2 }");
  await expect(code).toContainText('groupBy={"city"}');
  await expect(page.getByRole('button', { name: 'Hide source' })).toHaveAttribute('aria-expanded', 'true');
});

test('the session panel reports size, rows and time', async ({ page }) => {
  await open(page);
  await sample(page);
  const panel = page.getByRole('region', { name: 'This session' });
  await expect(panel).toContainText('5,000');
  await expect(panel).toContainText(/Until ready\s*\d+\.\d+ s/);
});

test('reflows at 400% zoom', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 256 });
  await open(page);
  await sample(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});
