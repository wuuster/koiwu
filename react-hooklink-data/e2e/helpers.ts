import type { Page } from '@playwright/test';
import type {} from './app/main'; // brings in the `window.harness` type

/** Opens the test page and waits for its harness. Returns the errors the page throws, as they happen. */
export async function openApp(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/');
  await page.waitForFunction(() => 'harness' in window);
  return problems;
}
