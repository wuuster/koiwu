// The engine in a real Web Worker, in each browser: what an app gets when it calls `createDataSource`. The right answers
// are worked out inside the page from the row number, by plain code that shares nothing with the engine.
import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

test.beforeEach(async ({ page }) => {
  await openApp(page);
});
test.afterEach(async ({ page }) => {
  await page.evaluate(() => window.harness.disposeAll()).catch(() => undefined);
});

test('the build starts one module worker, and disposing ends it', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const { id, snapshot } = await h.openGenerated({ kind: 'csv', rows: 100 });
    const during = { created: h.workers.created(), live: h.workers.live(), log: h.workers.log() };
    h.dispose(id);
    return { status: snapshot.status, during, after: h.workers.live() };
  });
  expect(result.status).toBe('ready');
  expect(result.during.created).toBe(1);
  expect(result.during.live).toBe(1);
  expect(result.during.log[0]?.type).toBe('module');
  expect(result.during.log[0]?.url).toMatch(/\.js$/);
  expect(result.after).toBe(0);
});

test('reads the columns and rows exactly as written, including quotes, commas and line breaks', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const { id, snapshot } = await h.openGenerated({ kind: 'csv', rows: 1000 });
    const rows = await h.get(id).getRows({}, { offset: 0, limit: 1000 });
    const wrong: number[] = [];
    for (const row of rows.rows) {
      if (JSON.stringify(row.cells) !== JSON.stringify(h.rowFor(row.row))) wrong.push(row.row);
    }
    return {
      rowCount: snapshot.rowCount,
      columns: snapshot.columns.map((c) => [c.key, c.type]),
      total: rows.total,
      wrong,
      first: rows.rows[0]!.cells[10],
      id: rows.rows[0]!.id,
      files: snapshot.files,
    };
  });
  expect(result.rowCount).toBe(1000);
  expect(result.total).toBe(1000);
  expect(result.wrong).toEqual([]);
  expect(result.first).toBe('said "hello", then\nleft');
  expect(result.id).toBe('0:1');
  expect(result.columns).toEqual([
    ['id', 'text'],
    ['name', 'text'],
    ['surname', 'text'],
    ['email', 'text'],
    ['city', 'text'],
    ['country', 'text'],
    ['amount', 'number'],
    ['qty', 'integer'],
    ['date', 'date'],
    ['active', 'boolean'],
    ['note', 'text'],
    ['balance', 'decimal'],
  ]);
  expect(result.files).toMatchObject([{ format: 'csv', records: 1000, rows: 1000, rejected: 0 }]);
});

test('CSV, NDJSON and a JSON array of the same rows give the same cells', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const out: Record<string, { wrong: number[]; rows: number; format: string }> = {};
    for (const kind of ['csv', 'ndjson', 'json'] as const) {
      const { id, snapshot } = await h.openGenerated({ kind, rows: 2000 });
      if (snapshot.status !== 'ready') throw new Error(`${kind}: ${snapshot.error?.message}`);
      const rows = await h.get(id).getRows({}, { offset: 0, limit: 2000 });
      const wrong: number[] = [];
      for (const row of rows.rows) if (JSON.stringify(row.cells) !== JSON.stringify(h.rowFor(row.row))) wrong.push(row.row);
      out[kind] = { wrong, rows: rows.total, format: snapshot.files[0]!.format };
    }
    return out;
  });
  expect(result).toEqual({
    csv: { wrong: [], rows: 2000, format: 'csv' },
    ndjson: { wrong: [], rows: 2000, format: 'ndjson' },
    json: { wrong: [], rows: 2000, format: 'json' },
  });
});

test('sorts numbers and keeps ties in file order, ascending and descending', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const n = 20000;
    const { id } = await h.openGenerated({ kind: 'csv', rows: n });
    const amounts = Array.from({ length: n }, (_, i) => Number(h.rowFor(i)[6]));
    const idsOf = async (direction: 'asc' | 'desc') => {
      const found: number[] = [];
      for (let offset = 0; offset < n; offset += 10000) {
        const rows = await h.get(id).getRows({ sort: [{ column: 'amount', direction }] }, { offset, limit: 10000, columns: ['id'] });
        found.push(...rows.rows.map((r) => r.row));
      }
      return found;
    };
    const ascending = [...amounts.keys()].sort((a, b) => amounts[a]! - amounts[b]! || a - b);
    const descending = [...amounts.keys()].sort((a, b) => amounts[b]! - amounts[a]! || a - b);
    const [asc, desc] = [await idsOf('asc'), await idsOf('desc')];
    return { asc: asc.join() === ascending.join(), desc: desc.join() === descending.join() };
  });
  expect(result).toEqual({ asc: true, desc: true });
});

test('filters and searches give the same counts as plain code', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const n = 30000;
    const { id } = await h.openGenerated({ kind: 'csv', rows: n });
    const rows = Array.from({ length: n }, (_, i) => h.rowFor(i));
    const total = async (query: Parameters<ReturnType<typeof h.get>['getRows']>[0]) => (await h.get(id).getRows(query, { offset: 0, limit: 1 })).total;
    return {
      city: [await total({ filters: [{ column: 'city', op: 'equals', value: 'Kraków' }] }), rows.filter((r) => r[4] === 'Kraków').length],
      between: [
        await total({ filters: [{ column: 'amount', op: 'between', value: '100', value2: '250.5' }] }),
        rows.filter((r) => Number(r[6]) >= 100 && Number(r[6]) <= 250.5).length,
      ],
      both: [
        await total({ filters: [{ column: 'city', op: 'in', values: ['Lagos', 'Osaka'] }, { column: 'qty', op: 'gte', value: '10' }] }),
        rows.filter((r) => ['Lagos', 'Osaka'].includes(r[4]!) && Number(r[7]) >= 10).length,
      ],
      active: [await total({ filters: [{ column: 'active', op: 'isTrue' }] }), rows.filter((r) => r[9] === 'true').length],
      not: [await total({ filters: [{ column: 'city', op: 'equals', value: 'Kraków', not: true }] }), rows.filter((r) => r[4] !== 'Kraków').length],
      // Any column, ignoring case; the accented name has to match whatever case the visitor typed.
      search: [await total({ search: 'ZOË' }), rows.filter((r) => r.join('\u0000').toLowerCase().includes('zoë')).length],
      searchNote: [await total({ search: 'then\nleft' }), rows.filter((r) => r.join('\u0000').toLowerCase().includes('then\nleft')).length],
    };
  });
  for (const [name, [got, expected]] of Object.entries(result)) {
    expect(got, name).toBe(expected);
    expect(expected, `${name} should match something`).toBeGreaterThan(0);
  }
});

test('text sorts agree with Intl.Collator, for accents, other scripts and numbers inside text', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const n = 6000;
    const { id } = await h.openGenerated({ kind: 'csv', rows: n });
    const surnames = Array.from({ length: n }, (_, i) => h.rowFor(i)[2]!);
    const read = async (collation: 'locale' | 'natural' | 'code', direction: 'asc' | 'desc' = 'asc') => {
      const rows = await h.get(id).getRows({ sort: [{ column: 'surname', collation, direction }] }, { offset: 0, limit: n, columns: ['surname'] });
      return rows.rows.map((r) => r.cells[0]!);
    };
    const same = (a: string[], b: string[]) => a.length === b.length && a.every((v, i) => v === b[i]);
    const locale = new Intl.Collator(undefined, { numeric: false });
    const natural = new Intl.Collator(undefined, { numeric: true });
    return {
      locale: same(await read('locale'), [...surnames].sort(locale.compare)),
      localeDesc: same(await read('locale', 'desc'), [...surnames].sort((a, b) => locale.compare(b, a))),
      natural: same(await read('natural'), [...surnames].sort(natural.compare)),
      code: same(await read('code'), [...surnames].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))),
      // The accented names must sit with their base letters, not after Z as a byte order would put them.
      firstAccented: (await read('locale')).findIndex((s) => s.startsWith('Åberg')),
      firstSmith: (await read('locale')).findIndex((s) => s.startsWith('Smith')),
    };
  });
  expect(result).toMatchObject({ locale: true, localeDesc: true, natural: true, code: true });
  expect(result.firstAccented).toBeGreaterThanOrEqual(0);
  expect(result.firstAccented).toBeLessThan(result.firstSmith);
});

test('decimal sums are exact where a double is not', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const n = 100_000;
    const { id } = await h.openGenerated({ kind: 'csv', rows: n });
    const stats = await h.get(id).stats!('balance', {});
    // balance = 9007199254740000 + 7 * id, with id % 10000 as four decimals.
    const count = BigInt(n);
    const whole = count * 9007199254740000n + (7n * count * (count - 1n)) / 2n;
    let fraction = 0n;
    for (let i = 0; i < n; i++) fraction += BigInt(i % 10000);
    const scaled = whole * 10000n + fraction;
    const exact = `${scaled / 10000n}.${String(scaled % 10000n).padStart(4, '0')}`;
    let double = 0;
    for (let i = 0; i < n; i++) double += Number(h.rowFor(i)[11]);
    const qty = await h.get(id).stats!('qty', {});
    let qtySum = 0;
    for (let i = 0; i < n; i++) qtySum += i % 13;
    return { sum: stats.sum, exact, double: String(double), qty: qty.sum, qtySum: String(qtySum), count: stats.count, max: stats.max };
  });
  expect(result.sum).toBe(result.exact);
  expect(result.double).not.toBe(result.exact); // the plain sum is wrong, which is why the engine does not use it
  expect(result.qty).toBe(result.qtySum);
  expect(result.count).toBe(100_000);
});

test('groups and summarises', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const n = 12000;
    const { id } = await h.openGenerated({ kind: 'csv', rows: n });
    const answer = await h.get(id).aggregate!({ groupBy: 'city', measures: [{ column: 'qty', fn: 'sum' }] }, {});
    const expected = new Map<string, { count: number; sum: number }>();
    for (let i = 0; i < n; i++) {
      const row = h.rowFor(i);
      const entry = expected.get(row[4]!) ?? { count: 0, sum: 0 };
      entry.count++;
      entry.sum += Number(row[7]);
      expected.set(row[4]!, entry);
    }
    return {
      groups: Object.fromEntries(answer.groups.map((g) => [g.key, { count: g.count, sum: Number(g.values[0]) }])),
      expected: Object.fromEntries(expected),
      truncated: answer.truncated,
    };
  });
  expect(result.groups).toEqual(result.expected);
  expect(result.truncated).toBe(false);
});

test('edits, undo, redo and stale edits', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const { id, snapshot } = await h.openGenerated({ kind: 'csv', rows: 500 });
    const source = h.get(id);
    const cell = async () => (await source.getRows({}, { offset: 5, limit: 1 })).rows[0]!;
    const before = await cell();
    const applied = await source.edit!.apply([{ row: 5, column: 'city', value: 'Nowhere', expected: before.cells[4] }]);
    const edited = await cell();
    const afterEdit = source.getSnapshot();
    let stale: string;
    try {
      const again = await source.edit!.apply([{ row: 5, column: 'city', value: 'Elsewhere', expected: 'not what is there' }]);
      stale = `applied ${again.applied}`;
    } catch (error) {
      stale = (error as { code?: string }).code ?? String(error);
    }
    const undone = await source.edit!.undo();
    const reverted = await cell();
    const redone = await source.edit!.redo();
    const again = await cell();
    return {
      startRevision: snapshot.revision,
      applied,
      before: before.cells[4],
      edited: [edited.cells[4], edited.edited],
      afterEdit: afterEdit.edits,
      stale,
      undone,
      reverted: [reverted.cells[4], reverted.edited],
      redone,
      again: again.cells[4],
      final: source.getSnapshot().edits,
    };
  });
  expect(result.before).toBe('Osaka');
  expect(result.applied).toMatchObject({ applied: 1 });
  expect(result.applied.revision).toBeGreaterThan(result.startRevision);
  expect(result.edited).toEqual(['Nowhere', [4]]);
  expect(result.afterEdit).toEqual({ count: 1, canUndo: true, canRedo: false });
  expect(result.stale).toMatch(/stale|invalid-edit|applied 0/);
  expect(result.undone.revision).toBeGreaterThan(result.applied.revision);
  expect(result.reverted[0]).toBe('Osaka');
  expect(result.reverted[1] ?? []).toEqual([]);
  expect(result.redone.revision).toBeGreaterThan(result.undone.revision);
  expect(result.again).toBe('Nowhere');
  expect(result.final).toMatchObject({ canUndo: true, canRedo: false });
});

test('exports the filtered and sorted rows as a stream, and defuses formulas in safe mode', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const n = 3000;
    const { id } = await h.openGenerated({ kind: 'csv', rows: n });
    const source = h.get(id);
    await source.edit!.apply([{ row: 0, column: 'city', value: '=HYPERLINK("x")' }]);
    const query = { filters: [{ column: 'qty', op: 'eq' as const, value: '12' }], sort: [{ column: 'id', direction: 'desc' as const, collation: 'natural' as const }] };
    const raw = await new Response(source.export!(query, { mode: 'raw', columns: ['id', 'city'], bom: false })).text();
    const safe = await new Response(source.export!({ filters: [{ column: 'id', op: 'equals', value: '0' }] }, { mode: 'safe', columns: ['id', 'city'], bom: false })).text();
    const expected = ['id,city'];
    for (let i = n - 1; i >= 0; i--) if (i % 13 === 12) expected.push(`${i},${i === 0 ? '' : h.rowFor(i)[4]}`);
    const json = await new Response(source.export!({ filters: [{ column: 'id', op: 'equals', value: '1' }] }, { format: 'json', columns: ['id', 'city'] })).text();
    return { raw, expected: expected.join('\r\n') + '\r\n', safe, json };
  });
  expect(result.raw).toBe(result.expected);
  // Safe mode quotes every field and puts a quote mark in front of anything a spreadsheet would run as a formula.
  expect(result.safe).toBe('"id","city"\r\n"0","\'=HYPERLINK(""x"")"\r\n');
  expect(JSON.parse(result.json)).toEqual([{ id: '1', city: 'Lagos' }]);
});

test('several files can be one table, with the file named in each row', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const a = h.generate({ kind: 'csv', rows: 300, name: 'january.csv' });
    const b = h.generate({ kind: 'csv', rows: 200, name: 'february.csv' });
    const id = h.open([a.id, b.id], { append: true });
    const snapshot = await h.waitFor(id);
    const last = await h.get(id).getRows({}, { offset: 495, limit: 5 });
    return { status: snapshot.status, rowCount: snapshot.rowCount, files: snapshot.files.map((f) => [f.name, f.rows]), last: last.rows.map((r) => [r.file, r.record, r.id]) };
  });
  expect(result.status).toBe('ready');
  expect(result.rowCount).toBe(500);
  expect(result.files).toEqual([['january.csv', 300], ['february.csv', 200]]);
  expect(result.last.at(-1)).toEqual([1, 200, '1:200']);
});

test('a UTF-16 file with a byte order mark opens', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const text = 'name,city\nZoë,Kraków\n日本,Osaka\n';
    const bytes = [0xff, 0xfe];
    for (let i = 0; i < text.length; i++) bytes.push(text.charCodeAt(i) & 255, text.charCodeAt(i) >> 8);
    const file = h.makeFile('wide.csv', [bytes]);
    const id = h.open([file.id]);
    const snapshot = await h.waitFor(id);
    const rows = snapshot.status === 'ready' ? await h.get(id).getRows({}, { offset: 0, limit: 10 }) : null;
    return { status: snapshot.status, error: snapshot.error, cells: rows?.rows.map((r) => r.cells) };
  });
  expect(result.error).toBeNull();
  expect(result.cells).toEqual([['Zoë', 'Kraków'], ['日本', 'Osaka']]);
});

test('aborting a request answers at once, and the worker takes the next one', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const { id } = await h.openGenerated({ kind: 'csv', megabytes: 25 });
    const source = h.get(id);
    const controller = new AbortController();
    const slow = source.getRows({ sort: [{ column: 'surname' }] }, { offset: 0, limit: 10 }, { signal: controller.signal }).then(
      () => 'finished',
      (error: Error) => error.name,
    );
    await h.sleep(30);
    const start = performance.now();
    controller.abort();
    const outcome = await slow;
    const answered = performance.now() - start;
    const next = performance.now();
    const rows = await source.getRows({}, { offset: 0, limit: 5 });
    return { outcome, answered, nextMs: performance.now() - next, rows: rows.rows.length, snapshot: source.getSnapshot().status, restarts: source.getSnapshot().restarts ?? 0 };
  });
  expect(result.outcome).toBe('AbortError');
  expect(result.answered).toBeLessThan(50);
  expect(result.rows).toBe(5);
  expect(result.snapshot).toBe('ready');
  expect(result.restarts).toBe(0); // the worker stopped by itself: it was not ended and replaced
});

test('a worker that ignores a cancel is ended and replaced, and the edits come back', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const file = h.generate({ kind: 'csv', rows: 400_000 });
    const id = h.openStubborn([file.id], { cancelGraceMs: 40, maxRestarts: 2, columns: h.columnTypes });
    await h.waitFor(id);
    const source = h.get(id);
    await source.edit!.apply([{ row: 7, column: 'city', value: 'Edited' }]);
    const controller = new AbortController();
    const slow = source.getRows({ sort: [{ column: 'surname' }] }, { offset: 0, limit: 5 }, { signal: controller.signal }).then(
      () => 'finished',
      (error: Error) => error.name,
    );
    await h.sleep(15);
    controller.abort();
    const outcome = await slow;
    // The worker was told to stop, did not, and is replaced after the grace period; wait for the new one to be ready.
    const deadline = performance.now() + 30_000;
    while ((source.getSnapshot().restarts ?? 0) < 1 || source.getSnapshot().status !== 'ready') {
      if (performance.now() > deadline) throw new Error(`no replacement: ${JSON.stringify(source.getSnapshot().status)}`);
      await h.sleep(20);
    }
    const row = (await source.getRows({}, { offset: 7, limit: 1 })).rows[0]!;
    return { outcome, restarts: source.getSnapshot().restarts, created: h.workers.created(), live: h.workers.live(), city: row.cells[4], edited: row.edited, edits: source.getSnapshot().edits };
  });
  expect(result.outcome).toBe('AbortError');
  expect(result.restarts).toBe(1);
  expect(result.created).toBe(2);
  expect(result.live).toBe(1); // the old one really was terminated
  expect(result.city).toBe('Edited');
  expect(result.edited).toEqual([4]);
  expect(result.edits.count).toBe(1);
});
