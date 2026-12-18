// Speed and memory on 100 MB files, in each browser, with the package as it is built. These are the release gates for
// the data engine: they run one at a time (`npm run test:perf`), because a second test running beside them would be
// measured too. Times are taken inside the page, so the test runner's own round trips are not in them.
//
// The limits are the plan's. `HOOKLINK_PERF_SLACK=2` doubles every limit, for a slower machine or a shared CI runner;
// the numbers are printed and saved either way.
import { expect, test, type Page } from '@playwright/test';
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dataFile } from './data';
import { openApp } from './helpers';

const slack = Number(process.env.HOOKLINK_PERF_SLACK ?? 1);
const limit = (ms: number) => ms * slack;

const csv = dataFile('csv', 100);
const ndjson = dataFile('ndjson', 100);
const json = dataFile('json', 100);

const report: Record<string, number | string | null> = {};
const note = (name: string, value: number | string | null) => {
  report[name] = typeof value === 'number' ? Math.round(value * 10) / 10 : value;
};

test.describe.configure({ mode: 'serial' });

let page: Page;
let project = '';
let mainId = '';

test.beforeAll(async ({ browser }, info) => {
  project = info.project.name;
  page = await browser.newPage();
  await openApp(page);
  const environment = await page.evaluate(() => window.harness.env());
  note('browser', environment.userAgent);
  note('cores', environment.cores);
});

test.afterAll(async () => {
  mkdirSync('test-results', { recursive: true });
  writeFileSync(`test-results/perf-${project}.json`, JSON.stringify(report, null, 2));
  console.log(`\n${project}\n` + Object.entries(report).map(([k, v]) => `  ${k.padEnd(44)} ${v}`).join('\n'));
  await page.close();
});

/**
 * What the browsers use, in megabytes: the resident memory of every process that was started from Playwright's browser
 * folder. The tests here run one at a time, so these are this test's browser and nothing else's.
 */
function residentMB(): number {
  const out = execSync('ps -axo rss=,command=', { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  let kilobytes = 0;
  for (const line of out.split('\n')) if (line.includes('ms-playwright')) kilobytes += Number(line.trim().split(/\s+/, 1)[0]);
  return kilobytes / 1024;
}

/** Hands a file from disk to the page, as a visitor choosing it would. */
async function pick(path: string): Promise<{ id: string; size: number }> {
  await page.setInputFiles('#picker', path);
  const [file] = await page.evaluate(() => window.harness.picked());
  return { id: file!.id, size: file!.size };
}

test('the first rows, and the whole index, of a 100 MB CSV', async () => {
  const { id: fileId } = await pick(csv.path);
  const result = await page.evaluate(async (fileId) => {
    const h = window.harness;
    const stop = h.watchFrames();
    const start = performance.now();
    const id = h.open([fileId], { columns: h.columnTypes });
    const first = await h.firstRows(id);
    const firstMs = performance.now() - start;
    const snapshot = await h.waitFor(id);
    const readyMs = performance.now() - start;
    const frames = stop();
    const rows = await h.get(id).getRows({}, { offset: 0, limit: 3 });
    return { id, firstMs, first, readyMs, status: snapshot.status, rowCount: snapshot.rowCount, error: snapshot.error, frames, memory: snapshot.memory, firstRow: rows.rows[0]?.cells, files: snapshot.files };
  }, fileId);
  mainId = result.id;
  note('csv first rows ms', result.firstMs);
  note('csv first rows were the preview', String(result.first.partial));
  note('csv index ready ms', result.readyMs);
  note('csv rows', result.rowCount);
  note('csv longest frame gap ms', result.frames.longestGapMs);
  note('csv engine memory used MB', result.memory.used / 1048576);
  note('csv engine memory peak MB', result.memory.peak / 1048576);
  expect(result.error).toBeNull();
  expect(result.status).toBe('ready');
  expect(result.rowCount).toBe(csv.rows); // every record found, at this size
  expect(result.files[0]).toMatchObject({ rejected: 0, blank: 0 });
  expect(result.firstMs).toBeLessThan(limit(500));
  expect(result.readyMs).toBeLessThan(limit(2000));
  expect(result.frames.longestGapMs).toBeLessThan(limit(50));
});

test('a page change is quick, and every page is right', async () => {
  const result = await page.evaluate(async (id) => {
    const h = window.harness;
    const source = h.get(id);
    const total = source.getSnapshot().rowCount;
    let seed = 12345;
    const random = () => (seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) / 4294967296;
    const times: number[] = [];
    const wrong: number[] = [];
    for (let i = 0; i < 60; i++) {
      const offset = i === 0 ? 0 : i === 1 ? total - 50 : Math.floor(random() * (total - 50));
      const start = performance.now();
      const rows = await source.getRows({}, { offset, limit: 50 });
      times.push(performance.now() - start);
      for (const row of rows.rows) if (JSON.stringify(row.cells) !== JSON.stringify(h.rowFor(row.row))) wrong.push(row.row);
      if (rows.rows.length !== 50) wrong.push(-offset);
    }
    times.sort((a, b) => a - b);
    return { median: times[30]!, p95: times[57]!, max: times[59]!, wrong };
  }, mainId);
  note('page change median ms', result.median);
  note('page change p95 ms', result.p95);
  note('page change max ms', result.max);
  expect(result.wrong).toEqual([]);
  expect(result.p95).toBeLessThan(limit(50));
});

test('a number sort', async () => {
  const result = await page.evaluate(async (id) => {
    const h = window.harness;
    const source = h.get(id);
    const total = source.getSnapshot().rowCount;
    const stop = h.watchFrames();
    const start = performance.now();
    const first = await source.getRows({ sort: [{ column: 'amount' }] }, { offset: 0, limit: 50, columns: ['id', 'amount'] });
    const ms = performance.now() - start;
    const frames = stop();
    const again = performance.now();
    await source.getRows({ sort: [{ column: 'amount' }] }, { offset: 1000, limit: 50, columns: ['id'] });
    const repeatMs = performance.now() - again;
    const last = await source.getRows({ sort: [{ column: 'amount', direction: 'desc' }] }, { offset: 0, limit: 5, columns: ['id', 'amount'] });
    // The answer, worked out directly: the 50 smallest amounts, with ties in file order.
    const amounts = new Float64Array(total);
    for (let i = 0; i < total; i++) amounts[i] = (h.mix(i) % 5000000) / 100;
    const order = Uint32Array.from({ length: total }, (_, i) => i).sort((a, b) => amounts[a]! - amounts[b]! || a - b);
    const smallest = Array.from(order.subarray(0, 50), String);
    const largest = Array.from(order.subarray(total - 5).reverse(), String);
    return { ms, repeatMs, frames, got: first.rows.map((r) => r.cells[0]), smallest, gotLast: last.rows.map((r) => r.cells[0]), largest, total: first.total };
  }, mainId);
  note('number sort ms', result.ms);
  note('number sort again (cached view) ms', result.repeatMs);
  note('number sort longest frame gap ms', result.frames.longestGapMs);
  expect(result.total).toBe(csv.rows);
  expect(result.got).toEqual(result.smallest);
  expect(result.gotLast.map(Number).sort((a, b) => a - b)).toEqual(result.largest.map(Number).sort((a, b) => a - b));
  expect(result.ms).toBeLessThan(limit(2000));
  expect(result.frames.longestGapMs).toBeLessThan(limit(50));
});

test('a locale text sort of names that are mostly not ASCII', async () => {
  const result = await page.evaluate(async (id) => {
    const h = window.harness;
    const source = h.get(id);
    const total = source.getSnapshot().rowCount;
    const stop = h.watchFrames();
    const start = performance.now();
    const first = await source.getRows({ sort: [{ column: 'surname' }] }, { offset: 0, limit: 200, columns: ['surname'] });
    const ms = performance.now() - start;
    const frames = stop();
    const last = await source.getRows({ sort: [{ column: 'surname' }] }, { offset: total - 200, limit: 200, columns: ['surname'] });
    const collator = new Intl.Collator(undefined, { numeric: false });
    const sorted = (rows: string[]) => rows.every((v, i) => i === 0 || collator.compare(rows[i - 1]!, v) <= 0);
    // The smallest and the largest of all, found by looking at every name once.
    let smallest = h.rowFor(0)[2]!;
    let largest = smallest;
    for (let i = 1; i < total; i++) {
      const name = h.rowFor(i)[2]!;
      if (collator.compare(name, smallest) < 0) smallest = name;
      if (collator.compare(name, largest) > 0) largest = name;
    }
    const head = first.rows.map((r) => r.cells[0]!);
    const tail = last.rows.map((r) => r.cells[0]!);
    return { ms, frames, headSorted: sorted(head), tailSorted: sorted(tail), head0: head[0], tail0: tail.at(-1), smallest, largest, headSample: head.slice(0, 3), tailSample: tail.slice(-3) };
  }, mainId);
  note('locale text sort ms', result.ms);
  note('locale text sort longest frame gap ms', result.frames.longestGapMs);
  expect(result.headSorted).toBe(true);
  expect(result.tailSorted).toBe(true);
  expect(result.head0).toBe(result.smallest);
  expect(result.tail0).toBe(result.largest);
  expect(result.ms).toBeLessThan(limit(6000));
  expect(result.frames.longestGapMs).toBeLessThan(limit(50));
});

test('filters, a search across every column, and exact sums', async () => {
  const result = await page.evaluate(async (id) => {
    const h = window.harness;
    const source = h.get(id);
    const total = source.getSnapshot().rowCount;
    const time = async <T>(work: () => Promise<T>) => {
      const start = performance.now();
      const value = await work();
      return { ms: performance.now() - start, value };
    };
    const contains = await time(() => source.getRows({ filters: [{ column: 'email', op: 'contains', value: 'user12' }] }, { offset: 0, limit: 1 }));
    const between = await time(() => source.getRows({ filters: [{ column: 'amount', op: 'between', value: '100', value2: '250' }] }, { offset: 0, limit: 1 }));
    const search = await time(() => source.getRows({ search: 'zoë12' }, { offset: 0, limit: 1 }));
    const sum = await time(() => source.stats!('balance', {}));
    let expectedContains = 0;
    let expectedBetween = 0;
    let expectedSearch = 0;
    const count = BigInt(total);
    let fraction = 0n;
    for (let i = 0; i < total; i++) {
      const row = h.rowFor(i);
      if (row[3]!.toLowerCase().includes('user12')) expectedContains++;
      const amount = Number(row[6]);
      if (amount >= 100 && amount <= 250) expectedBetween++;
      if (row.join('\u0000').toLowerCase().includes('zoë12')) expectedSearch++;
      fraction += BigInt(i % 10000);
    }
    const scaled = (count * 9007199254740000n + (7n * count * (count - 1n)) / 2n) * 10000n + fraction;
    const exact = `${scaled / 10000n}.${String(scaled % 10000n).padStart(4, '0')}`;
    return {
      contains: [contains.ms, contains.value.total, expectedContains],
      between: [between.ms, between.value.total, expectedBetween],
      search: [search.ms, search.value.total, expectedSearch],
      sum: [sum.ms, sum.value.sum, exact],
    };
  }, mainId);
  note('filter contains (text) ms', result.contains[0] as number);
  note('filter between (number) ms', result.between[0] as number);
  note('search every column ms', result.search[0] as number);
  note('exact decimal sum ms', result.sum[0] as number);
  expect(result.contains[1]).toBe(result.contains[2]);
  expect(result.between[1]).toBe(result.between[2]);
  expect(result.search[1]).toBe(result.search[2]);
  expect(result.sum[1]).toBe(result.sum[2]);
  expect(result.contains[2]).toBeGreaterThan(0);
  // Not plan targets: a guard against something pathological.
  for (const [name, [ms]] of Object.entries(result)) expect(ms as number, name).toBeLessThan(limit(10_000));
});

test('cancelling a long sort frees the worker within 100 ms', async () => {
  const result = await page.evaluate(async (id) => {
    const h = window.harness;
    const source = h.get(id);
    const controller = new AbortController();
    // A sort that has not been done yet on this source, so there is real work to stop.
    const slow = source.getRows({ sort: [{ column: 'email' }] }, { offset: 0, limit: 10 }, { signal: controller.signal }).then(
      () => 'finished',
      (error: Error) => error.name,
    );
    await h.sleep(250);
    const asked = performance.now();
    controller.abort();
    const outcome = await slow;
    const answeredMs = performance.now() - asked;
    // The worker is free when a different request is answered.
    const probe = performance.now();
    await source.getRows({}, { offset: 500_000, limit: 10 });
    const freeMs = performance.now() - asked;
    return { outcome, answeredMs, freeMs, probeMs: performance.now() - probe, restarts: source.getSnapshot().restarts ?? 0, live: h.workers.live() };
  }, mainId);
  note('cancel: caller answered ms', result.answeredMs);
  note('cancel: worker free for the next request ms', result.freeMs);
  expect(result.outcome).toBe('AbortError');
  expect(result.freeMs).toBeLessThan(limit(100));
  expect(result.restarts).toBe(0); // it stopped by itself and was not ended
  expect(result.live).toBe(1);
});

test('100 filter changes in a row, each cancelling the last: only the last answer is used, and it is right', async () => {
  const result = await page.evaluate(async (id) => {
    const h = window.harness;
    const source = h.get(id);
    const total = source.getSnapshot().rowCount;
    let controller: AbortController | null = null;
    const settled: Array<{ n: number; outcome: string }> = [];
    let lastTotal = -1;
    let latest = -1;
    let pending: Promise<void> = Promise.resolve();
    const stop = h.watchFrames();
    for (let n = 0; n < 100; n++) {
      controller?.abort();
      controller = new AbortController();
      latest = n;
      const value = String(n * 37 + 11);
      pending = source.getRows({ filters: [{ column: 'id', op: 'contains', value }] }, { offset: 0, limit: 5 }, { signal: controller.signal }).then(
        (rows) => {
          settled.push({ n, outcome: 'answered' });
          if (n === 99) lastTotal = rows.total;
        },
        (error: Error) => void settled.push({ n, outcome: n === 99 ? `${error.name}: ${error.message}` : error.name }),
      );
      await h.sleep(n % 7 === 0 ? 0 : 4); // typing: some changes are quick, some are slower
    }
    const start = performance.now();
    await pending;
    const lastMs = performance.now() - start;
    await h.sleep(300); // anything stale would arrive by now
    const frames = stop();
    let expected = 0;
    const needle = String(99 * 37 + 11);
    for (let i = 0; i < total; i++) if (String(i).includes(needle)) expected++;
    const lateAnswers = settled.filter((s) => s.outcome === 'answered' && s.n !== latest);
    // An older answer arriving after a newer one had been answered would be a stale result on screen.
    const answered = settled.filter((s) => s.outcome === 'answered').map((s) => s.n);
    const outOfOrder = answered.some((n, i) => i > 0 && n < answered[i - 1]!);
    return { lastTotal, lastOutcome: settled.find((x) => x.n === 99)?.outcome, expected, lastMs, outcomes: settled.length, answeredOlder: lateAnswers.length, outOfOrder, frames };
  }, mainId);
  note('100 filter changes: last answer ms', result.lastMs);
  note('100 filter changes: older answers that still arrived', result.answeredOlder);
  expect(result.outcomes).toBe(100);
  expect(result.lastOutcome).toBe('answered');
  expect(result.lastTotal).toBe(result.expected);
  expect(result.expected).toBeGreaterThan(0);
  expect(result.outOfOrder).toBe(false);
  expect(result.frames.longestGapMs).toBeLessThan(limit(50));
});

test('10,000 edits at once, then one at a time, then undone', async () => {
  const result = await page.evaluate(async (id) => {
    const h = window.harness;
    const source = h.get(id);
    const stop = h.watchFrames();
    const memoryBefore = source.getSnapshot().memory.used;
    const patches = Array.from({ length: 10_000 }, (_, i) => ({ row: i * 83, column: 'note', value: `edited ${i}` }));
    const start = performance.now();
    const applied = await source.edit!.apply(patches);
    const batchMs = performance.now() - start;
    const afterBatch = source.getSnapshot();
    const sample = await source.getRows({}, { offset: 83 * 5, limit: 1, columns: ['id', 'note'] });
    const single: number[] = [];
    for (let i = 0; i < 200; i++) {
      const t = performance.now();
      await source.edit!.apply([{ row: i * 13 + 1, column: 'city', value: `City ${i}` }]);
      single.push(performance.now() - t);
    }
    single.sort((a, b) => a - b);
    const afterSingles = source.getSnapshot();
    // Undo everything that was done, one step at a time, and look at a cell edited in the batch.
    let undone = 0;
    const undoStart = performance.now();
    while (source.getSnapshot().edits.canUndo) {
      await source.edit!.undo();
      undone++;
    }
    const undoMs = performance.now() - undoStart;
    const restored = await source.getRows({}, { offset: 83 * 5, limit: 1, columns: ['note'] });
    const frames = stop();
    return {
      applied,
      batchMs,
      count: afterBatch.edits.count,
      sample: sample.rows[0]?.cells,
      sampleEdited: sample.rows[0]?.edited,
      singleMedian: single[100]!,
      singleP95: single[190]!,
      afterSingles: afterSingles.edits,
      memory: afterSingles.memory,
      memoryBefore,
      memoryAfterUndo: source.getSnapshot().memory.used,
      undone,
      undoMs,
      restored: restored.rows[0]?.cells,
      after: source.getSnapshot().edits,
      frames,
    };
  }, mainId);
  note('10,000 edits in one call ms', result.batchMs);
  note('one edit per call median ms', result.singleMedian);
  note('one edit per call p95 ms', result.singleP95);
  note('undo all ms', result.undoMs);
  note('edit memory used / limit MB', `${(result.memory.used / 1048576).toFixed(1)} / ${(result.memory.limit / 1048576).toFixed(0)}`);
  note('edits longest frame gap ms', result.frames.longestGapMs);
  note('memory used before edits / with edits / after undo MB', `${(result.memoryBefore / 1048576).toFixed(1)} / ${(result.memory.used / 1048576).toFixed(1)} / ${(result.memoryAfterUndo / 1048576).toFixed(1)}`);
  expect(result.applied.applied).toBe(10_000);
  expect(result.count).toBe(10_000);
  expect(result.sample).toEqual(['415', 'edited 5']);
  expect(result.sampleEdited).toEqual([1]);
  expect(result.afterSingles.count).toBe(10_200);
  expect(result.memory.used).toBeLessThanOrEqual(result.memory.limit);
  expect(result.memoryBefore).toBeGreaterThan(10 * 1048576); // the sorted views and text columns built so far are counted, not just the index
  expect(result.restored).toEqual(['ok']); // row 415 is not a multiple of 7 or 50
  expect(result.after).toMatchObject({ count: 0, canUndo: false, canRedo: true });
  expect(result.batchMs).toBeLessThan(limit(2000));
  expect(result.singleP95).toBeLessThan(limit(50));
  expect(result.frames.longestGapMs).toBeLessThan(limit(100));
});

test('a source too big for its memory budget is refused at once', async () => {
  const { id: fileId } = await pick(csv.path);
  const result = await page.evaluate(async (fileId) => {
    const h = window.harness;
    const start = performance.now();
    const id = h.open([fileId], { memoryBudget: 4_000_000 });
    const snapshot = await h.waitFor(id);
    const ms = performance.now() - start;
    const used = snapshot.memory;
    h.dispose(id);
    return { status: snapshot.status, error: snapshot.error, ms, used, live: h.workers.live() };
  }, fileId);
  note('memory refusal ms', result.ms);
  expect(result.status).toBe('error');
  expect(result.error).toMatchObject({ code: 'memory' });
  expect(result.used.peak).toBeLessThanOrEqual(result.used.limit);
  expect(result.ms).toBeLessThan(limit(2000));
});

test('NDJSON and a JSON array of 100 MB: validated and indexed', async () => {
  const out: Record<string, { ready: number; first: number; rows: number; status: string; error: unknown; wrong: number; frame: number }> = {};
  for (const [kind, written] of [['ndjson', ndjson], ['json', json]] as const) {
    const { id: fileId } = await pick(written.path);
    out[kind] = await page.evaluate(async (fileId) => {
      const h = window.harness;
      const stop = h.watchFrames();
      const start = performance.now();
      const id = h.open([fileId], { columns: h.columnTypes });
      const first = await h.firstRows(id);
      const snapshot = await h.waitFor(id);
      const ready = performance.now() - start;
      const frame = stop().longestGapMs;
      const spot = await h.get(id).getRows({}, { offset: 400_000, limit: 3 });
      const wrong = spot.rows.filter((r) => JSON.stringify(r.cells) !== JSON.stringify(h.rowFor(r.row))).length;
      h.dispose(id);
      return { ready, first: first.ms, rows: snapshot.rowCount, status: snapshot.status, error: snapshot.error, wrong, frame };
    }, fileId);
    note(`${kind} first rows ms`, out[kind]!.first);
    note(`${kind} index ready ms (validated)`, out[kind]!.ready);
    note(`${kind} longest frame gap ms`, out[kind]!.frame);
  }
  expect(out.ndjson).toMatchObject({ status: 'ready', error: null, rows: ndjson.rows, wrong: 0 });
  expect(out.json).toMatchObject({ status: 'ready', error: null, rows: json.rows, wrong: 0 });
  expect(out.ndjson!.first).toBeLessThan(limit(500));
  expect(out.json!.first).toBeLessThan(limit(500));
  expect(out.ndjson!.ready).toBeLessThan(limit(2000));
  expect(out.json!.ready).toBeLessThan(limit(2000));
});

test('three 100 MB files open together as three sources', async () => {
  const paths = [csv.path, ndjson.path, json.path];
  const ids: string[] = [];
  for (const path of paths) ids.push((await pick(path)).id);
  const result = await page.evaluate(async (ids) => {
    const h = window.harness;
    const stop = h.watchFrames();
    const start = performance.now();
    const sources = ids.map((fileId) => h.open([fileId], { columns: h.columnTypes }));
    const snapshots = await Promise.all(sources.map((id) => h.waitFor(id)));
    const ms = performance.now() - start;
    const sorted = await Promise.all(sources.map((id) => h.get(id).getRows({ sort: [{ column: 'amount' }] }, { offset: 0, limit: 5, columns: ['id'] })));
    const sortMs = performance.now() - start;
    // Each file has its own number of rows, so each has its own five smallest amounts (ties in file order).
    const smallest = (total: number) => {
      const amounts = new Float64Array(total);
      for (let i = 0; i < total; i++) amounts[i] = (h.mix(i) % 5000000) / 100;
      return Array.from(Uint32Array.from({ length: total }, (_, i) => i).sort((a, b) => amounts[a]! - amounts[b]! || a - b).subarray(0, 5), String).join();
    };
    const right = sorted.map((r, i) => r.rows.map((x) => x.cells[0]).join() === smallest(snapshots[i]!.rowCount));
    const frames = stop();
    const live = h.workers.live();
    for (const id of sources) h.dispose(id);
    return { ms, sortMs, statuses: snapshots.map((s) => s.status), rows: snapshots.map((s) => s.rowCount), right, live, frames };
  }, ids);
  note('three sources: all indexed ms', result.ms);
  note('three sources: all sorted by number ms', result.sortMs);
  note('three sources: longest frame gap ms', result.frames.longestGapMs);
  expect(result.statuses).toEqual(['ready', 'ready', 'ready']);
  expect(result.right).toEqual([true, true, true]);
  expect(result.sortMs).toBeLessThan(limit(8000));
  expect(result.frames.longestGapMs).toBeLessThan(limit(50));
});

test('50 times open, read and close, without growth', async () => {
  await page.evaluate((id) => window.harness.dispose(id), mainId); // only the cycles below should be running
  const { id: fileId } = await pick(csv.path);
  const cycles = (count: number) =>
    page.evaluate(async ([fileId, count]) => {
      const h = window.harness;
      const created = h.workers.created();
      const times: number[] = [];
      for (let cycle = 0; cycle < (count as number); cycle++) {
        const start = performance.now();
        const id = h.open([fileId as string], { columns: h.columnTypes });
        await h.waitFor(id);
        await h.get(id).getRows({}, { offset: 300_000, limit: 50 });
        h.dispose(id);
        times.push(performance.now() - start);
      }
      await h.sleep(300);
      return { created: h.workers.created() - created, live: h.workers.live(), median: times.sort((a, b) => a - b)[Math.floor(times.length / 2)]! };
    }, [fileId, count] as const);
  const settle = async () => {
    await page.evaluate(() => window.harness.sleep(700));
    return residentMB();
  };
  const first = await cycles(10); // the first cycles warm the browser up
  const afterTen = await settle();
  const middle = await cycles(20);
  const afterThirty = await settle();
  const last = await cycles(20);
  const afterFifty = await settle();
  note('open-read-close median ms', last.median);
  note('browser memory after 10 cycles MB', afterTen);
  note('browser memory after 30 cycles MB', afterThirty);
  note('browser memory after 50 cycles MB', afterFifty);
  expect([first.created, middle.created, last.created]).toEqual([10, 20, 20]);
  expect(last.live).toBe(0); // every worker was really ended
  // After the warm-up, forty more cycles must not keep adding memory.
  expect(afterFifty - afterTen).toBeLessThan(Math.max(100, afterTen * 0.25));
});
