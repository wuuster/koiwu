// How the table feels on a 100 MB file, in each browser, as built. These are release gates, and they run one at a
// time (`npm run test:perf`): a second test beside them would be measured too. Times are taken inside the page, from
// the moment the page is handed the event to the moment the change is on screen (the next frame), so the test
// runner's own round trips are not in them. `HOOKLINK_PERF_SLACK=2` doubles every limit for a slower machine.
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dataFile } from '../../react-hooklink-data/e2e/data';

declare global {
  interface Window {
    __gap: { max: number; last: number; on: boolean };
  }
}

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
  writeFileSync(`test-results/table-perf-${project}.json`, JSON.stringify(report, null, 2));
  console.log(`\n${project}\n` + Object.entries(report).map(([k, v]) => `  ${k.padEnd(48)} ${v}`).join('\n'));
  await page.close();
});

/** Opens the table over the 100 MB file, chosen from disk as a visitor would, and waits for every row to be counted. */
async function openTable(query: string) {
  await page.goto(`/?case=table&rows=0&${query}`);
  await page.setInputFiles('#picker', csv.path);
  await expect(page.locator('tbody td').first()).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('[data-hl-part="count"]')).toHaveText(`${csv.rows.toLocaleString('en-US')} rows`, { timeout: 120_000 });
}

/** The longest time between two frames while a function runs in the page. */
const frames = `
  window.__gap = { max: 0, last: performance.now(), on: false };
  const tick = (now) => { if (window.__gap.on) window.__gap.max = Math.max(window.__gap.max, now - window.__gap.last); window.__gap.last = now; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
`;

test('pages: a page already read is in the document within 16 ms, and one not yet read within a moment', async () => {
  await openTable('selectable');
  const result = await page.evaluate(async () => {
    const first = () => document.querySelector('tbody tr td:nth-child(2)')?.textContent ?? '';
    // From the click to the moment the rows on the page are the new ones (a mutation observer fires within the same
    // task, so this is the work, not a multiple of the frame), and then to the frame that paints them.
    const go = (name: string) =>
      new Promise<{ changed: number; painted: number; first: string }>((resolve, reject) => {
        const before = first();
        const button = document.querySelector<HTMLElement>(`nav [data-kind="${name}"]`);
        if (!button) return reject(new Error(`No ${name}`));
        const body = document.querySelector('tbody')!;
        const start = performance.now();
        const observer = new MutationObserver(() => {
          if (first() === before) return;
          observer.disconnect();
          const changed = performance.now() - start;
          requestAnimationFrame(() => resolve({ changed, painted: performance.now() - start, first: first() }));
        });
        observer.observe(body, { childList: true, subtree: true, characterData: true });
        button.click();
        setTimeout(() => (observer.disconnect(), reject(new Error('The rows did not change'))), 5000);
      });
    const forward = [] as Awaited<ReturnType<typeof go>>[];
    for (let i = 0; i < 8; i++) forward.push(await go('next'));
    await new Promise((r) => setTimeout(r, 300));
    const back = [] as Awaited<ReturnType<typeof go>>[];
    for (let i = 0; i < 8; i++) back.push(await go('previous'));
    return { forward: forward.map((f) => f.changed), back: back.map((f) => f.changed), painted: back.map((f) => f.painted), last: back[back.length - 1]!.first };
  });
  const sorted = (xs: number[]) => [...xs].sort((a, b) => a - b);
  note('page change, first visit, median ms', sorted(result.forward)[4]!);
  note('page change, first visit, worst ms', Math.max(...result.forward));
  note('page change, already read, median ms', sorted(result.back)[4]!);
  note('page change, already read, worst ms', Math.max(...result.back));
  note('page change, already read, until painted, median ms', sorted(result.painted)[4]!);
  expect(result.last).toBe('0');
  expect(sorted(result.back)[4]!).toBeLessThan(limit(16)); // the plan's gate: a page already read is in the document within a frame
  expect(Math.max(...result.forward)).toBeLessThan(limit(150));
});

test('editing: the edited cell shows the new value within 50 ms, and the page never stops for 50 ms', async () => {
  await openTable('editable');
  await page.evaluate(frames);
  const times: number[] = [];
  for (let i = 0; i < 12; i++) {
    const cell = page.locator(`[data-cell="${i}:1"]`);
    await cell.dblclick();
    const editor = page.getByRole('textbox', { name: /Edit name/ });
    await editor.fill(`Edited ${i}`);
    const ms = await page.evaluate(
      (i) =>
        new Promise<number>((resolve) => {
          const target = document.querySelector(`[data-cell="${i}:1"]`)!;
          const seen = () => target.textContent?.startsWith(`Edited ${i}`) && !target.querySelector('input');
          const start = performance.now();
          window.__gap.on = true;
          const observer = new MutationObserver(() => {
            if (seen()) {
              observer.disconnect();
              requestAnimationFrame(() => resolve(performance.now() - start));
            }
          });
          observer.observe(target, { childList: true, subtree: true, characterData: true });
          const input = target.querySelector('input')!;
          input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
        }),
      i,
    );
    times.push(ms);
  }
  const gap = await page.evaluate(() => window.__gap.max);
  times.sort((a, b) => a - b);
  note('edit visible, median ms', times[6]!);
  note('edit visible, worst ms', times[times.length - 1]!);
  note('longest gap between frames while editing ms', gap);
  expect(times[times.length - 1]!).toBeLessThan(limit(50));
  expect(gap).toBeLessThan(limit(50) + 20); // a frame is 16 ms; the gap counts the frame the edit is painted in
});

test('scrolling: 872,000 rows scale to a bar the browsers allow, and every jump lands on the right rows', async () => {
  await openTable('mode=scroll&height=500');
  await page.evaluate(frames);
  const result = await page.evaluate(async () => {
    const scroller = document.querySelector<HTMLElement>('[data-hl-part="scroller"]')!;
    const spacer = document.querySelector<HTMLElement>('[data-hl-part="spacer"]')!;
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
    const firstIndex = () => Number(document.querySelector('tbody tr:not([data-placeholder])')?.getAttribute('aria-rowindex') ?? -1);
    const firstId = () => Number(document.querySelector('tbody tr:not([data-placeholder]) td')?.textContent ?? -1); // the id column: row number from 0
    const jumps: Array<{ to: number; ms: number; index: number; id: number }> = [];
    const total = Math.round((scroller.scrollHeight - scroller.clientHeight) / 40);
    window.__gap.on = true;
    for (const share of [1, 0.5, 0.123, 0.987, 0]) {
      const before = firstIndex();
      scroller.scrollTop = share * (scroller.scrollHeight - scroller.clientHeight);
      const start = performance.now();
      for (let i = 0; i < 1000; i++) {
        await wait(3);
        if (firstIndex() !== before && firstId() >= 0) break; // other rows are drawn, and they have their text
      }
      jumps.push({ to: share, ms: performance.now() - start, index: firstIndex(), id: firstId() });
    }
    // A long, steady scroll: 400 steps of a mouse wheel.
    window.__gap.max = 0;
    for (let i = 0; i < 400; i++) {
      scroller.scrollTop += 120;
      await new Promise((r) => requestAnimationFrame(r));
    }
    return { jumps, spacer: spacer.getBoundingClientRect().height, total, steady: window.__gap.max };
  });
  note('scroll area height px', result.spacer);
  result.jumps.forEach((j) => note(`jump to ${j.to} of the way: rows drawn after ms`, j.ms));
  note('longest gap between frames, 400 wheel steps ms', result.steady);
  expect(result.spacer).toBeLessThanOrEqual(10_000_000 + 600);
  for (const jump of result.jumps) {
    expect(jump.id, `jump to ${jump.to}`).toBe(jump.index - 2); // the id column counts from 0; aria-rowindex from 1, after the heading row
    expect(jump.ms).toBeLessThan(limit(1500));
  }
  const end = result.jumps[0]!;
  expect(end.index).toBeGreaterThan(csv.rows - 40);
  expect(result.steady).toBeLessThan(limit(50) + 20);
});

test('sorting a column of the 100 MB file, then a page of it, and the table says what happened', async () => {
  await openTable('selectable');
  const start = Date.now();
  await page.getByRole('button', { name: /amount/ }).click();
  await expect(page.locator('th[aria-sort="ascending"]')).toContainText('amount');
  await expect(page.locator('[data-hl-part="table"][aria-busy]')).toHaveCount(0, { timeout: 30_000 });
  note('number sort until the table is settled ms', Date.now() - start);
  // One message, half a second after the changes stop, with the sort and the number of rows.
  await expect(page.locator('[data-hooklink-live]')).toContainText(`Sorted by amount, ascending. ${csv.rows.toLocaleString('en-US')} rows`, { timeout: 5000 });
});
