// How the charts feel on a 100 MB file, in each browser, as built. Release gates, run one at a time
// (`npm run test:perf`). `HOOKLINK_PERF_SLACK=2` doubles every limit for a slower machine.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dataFile } from '../../react-hooklink-data/e2e/data';

const slack = Number(process.env.HOOKLINK_PERF_SLACK ?? 1);
const limit = (ms: number) => ms * slack;
const csv = dataFile('csv', 100);
const report: Record<string, number | string> = {};
const note = (name: string, value: number | string) => (report[name] = typeof value === 'number' ? Math.round(value * 10) / 10 : value);

test.describe.configure({ mode: 'serial' });
let page: Page;
let project = '';

test.beforeAll(async ({ browser }, info) => {
  project = info.project.name;
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', (error) => note(`page error ${Object.keys(report).length}`, error.message));
});
test.afterAll(async () => {
  mkdirSync('test-results', { recursive: true });
  writeFileSync(`test-results/charts-perf-${project}.json`, JSON.stringify(report, null, 2));
  console.log(`\n${project}\n` + Object.entries(report).map(([k, v]) => `  ${k.padEnd(52)} ${v}`).join('\n'));
  await page.close();
});

test('every chart is drawn from the whole file, and a linked choice shows in the table within 100 ms', async () => {
  const opened = Date.now();
  await page.goto('/?case=chartsbig');
  await page.setInputFiles('#picker', csv.path);
  await expect(page.getByRole('group', { name: 'Amount by date' }).locator('[data-hl-part="line"]')).toBeAttached({ timeout: 120_000 });
  await expect(page.getByRole('group', { name: 'Rows by city' }).locator('[data-hl-part="row"]')).toHaveCount(6, { timeout: 120_000 });
  await expect(page.getByRole('group', { name: 'Amount' }).locator('[data-hl-part="mark"]')).toHaveCount(40, { timeout: 120_000 });
  await expect(page.getByRole('group', { name: 'Amount by quantity' }).locator('[data-hl-part="points"] circle').first()).toBeAttached({ timeout: 120_000 });
  await expect(page.locator('[data-hl="stat-card"] [data-hl-part="value"] span')).toHaveText(csv.rows.toLocaleString('en-US'), { timeout: 120_000 });
  note('file to every chart drawn, ms', Date.now() - opened);
  note('scatter points drawn', await page.getByRole('group', { name: 'Amount by quantity' }).locator('[data-hl-part="points"] circle').count());

  // Choosing a bar: how long until the chosen bar is marked, and until the table's rows are the filtered ones.
  const marked: number[] = [];
  const table: number[] = [];
  const cards: number[] = [];
  for (let i = 0; i < 6; i++) {
    const result = await page.evaluate(
      (i) =>
        new Promise<{ marked: number; table: number; card: number }>((resolve, reject) => {
          const hit = document.querySelectorAll('[aria-label="Rows by city"] [data-hl-part="hit"]')[i] as SVGElement;
          const first = () => document.querySelector('tbody tr td:nth-child(5)')?.textContent ?? '';
          const card = () => document.querySelector('[data-hl="stat-card"] [data-hl-part="value"] span')?.textContent ?? '';
          const beforeCard = card();
          const start = performance.now();
          const out = { marked: 0, table: 0, card: 0 };
          const done = () => out.marked && out.table && out.card && resolve(out);
          const watch = (target: Element, check: () => boolean, key: 'marked' | 'table' | 'card') => {
            const observer = new MutationObserver(() => {
              if (!check()) return;
              observer.disconnect();
              requestAnimationFrame(() => {
                out[key] = performance.now() - start;
                done();
              });
            });
            observer.observe(target, { childList: true, subtree: true, attributes: true, characterData: true });
          };
          watch(document.querySelector('[aria-label="Rows by city"]')!, () => !!document.querySelector('[aria-label="Rows by city"] [data-selected]'), 'marked');
          watch(document.querySelector('tbody')!, () => first() !== '' && new Set([...document.querySelectorAll('tbody tr td:nth-child(5)')].map((c) => c.textContent)).size === 1, 'table');
          watch(document.querySelector('[data-hl="stat-card"]')!, () => card() !== beforeCard, 'card');
          hit.dispatchEvent(new MouseEvent('click', { bubbles: true }));
          setTimeout(() => reject(new Error('The charts and table did not follow')), 20_000);
        }),
      i,
    );
    marked.push(result.marked);
    table.push(result.table);
    cards.push(result.card);
    // Clear the choice again by choosing the same bar.
    await page.evaluate((i) => (document.querySelectorAll('[aria-label="Rows by city"] [data-hl-part="hit"]')[i] as SVGElement).dispatchEvent(new MouseEvent('click', { bubbles: true })), i);
    await expect(page.locator('[data-hl="stat-card"] [data-hl-part="value"] span')).toHaveText(csv.rows.toLocaleString('en-US'), { timeout: 60_000 });
  }
  const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
  note('choose a bar: bar marked, median ms', median(marked));
  note('choose a bar: table rows filtered, median ms', median(table));
  note('choose a bar: table rows filtered, worst ms', Math.max(...table));
  note('choose a bar: card total follows, median ms (count over 872k rows)', median(cards));
  expect(median(marked)).toBeLessThan(limit(100));
  expect(median(table)).toBeLessThan(limit(100));
});
