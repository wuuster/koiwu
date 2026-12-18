import { describe, expect, it, vi } from 'vitest';
import { Engine } from './engine';
import { DataError, fromErrorInfo, toErrorInfo, WorkerTerminatedError } from './errors';
import { yieldNow } from './bytes';
import type { Query } from '../types';
import { rng } from '../test-support/random';

const file = (text: string | Uint8Array, name = 'data.csv') => new File([text as BlobPart], name);
const open = async (files: File[], options: ConstructorParameters<typeof Engine>[0] = {}) => {
  const engine = new Engine(options);
  await engine.open(files);
  return engine;
};
const all = (engine: Engine, query: Query = {}) => engine.getRows(query, { offset: 0, limit: 10_000 });
const cells = async (engine: Engine, query: Query = {}) => (await all(engine, query)).rows.map((r) => r.cells);

describe('several files', () => {
  it('appended: columns lined up by header, a File column, record numbers per file', async () => {
    const engine = await open([file('a,b\n1,2\n3,4\n', 'one.csv'), file('b,c,a\n5,6,7\n', 'two.csv')], { append: true });
    const snap = engine.getSnapshot();
    expect(snap.columns.map((c) => c.key)).toEqual(['File', 'a', 'b', 'c']);
    expect(snap.rowCount).toBe(3);
    expect(snap.files.map((f) => [f.name, f.rows])).toEqual([['one.csv', 2], ['two.csv', 1]]);
    const rows = await all(engine);
    expect(rows.rows.map((r) => [r.id, r.file, r.record, ...r.cells])).toEqual([
      ['0:1', 0, 1, 'one.csv', '1', '2', ''],
      ['0:2', 0, 2, 'one.csv', '3', '4', ''],
      ['1:1', 1, 1, 'two.csv', '7', '5', '6'],
    ]);
    expect((await cells(engine, { filters: [{ column: 'File', op: 'equals', value: 'two.csv' }] }))).toEqual([['two.csv', '7', '5', '6']]);
    expect((await cells(engine, { sort: [{ column: 'a', direction: 'desc' }] })).map((r) => r[1])).toEqual(['7', '3', '1']);
    await expect(engine.edit.apply([{ row: 0, column: 'File', value: 'x' }])).rejects.toMatchObject({ code: 'invalid-edit' });
    await engine.edit.apply([{ row: 2, column: 'c', value: 'six' }]);
    expect((await cells(engine))[2]).toEqual(['two.csv', '7', '5', 'six']);
    engine.dispose();
  });

  it('appended: CSV and NDJSON together, matched by name', async () => {
    const engine = await open([file('id,name\n1,Ann\n', 'a.csv'), file('{"name":"Bo","id":2,"x":true}\n', 'b.ndjson')], { append: true });
    expect(engine.getSnapshot().columns.map((c) => c.key)).toEqual(['File', 'id', 'name', 'x']);
    expect(await cells(engine)).toEqual([['a.csv', '1', 'Ann', ''], ['b.ndjson', '2', 'Bo', 'true']]);
  });

  it('appended: repeated headers are matched in order, and a bad file stops the whole open cleanly', async () => {
    const engine = await open([file('k,k\n1,2\n', 'a.csv'), file('k,k\n3,4\n', 'b.csv')], { append: true });
    expect(engine.getSnapshot().columns.map((c) => c.key)).toEqual(['File', 'k#0', 'k#1']);
    expect(await cells(engine)).toEqual([['a.csv', '1', '2'], ['b.csv', '3', '4']]);
    const broken = new Engine({ append: true });
    await expect(broken.open([file('a,b\n1,2\n'), file('{"a":1}', 'b.json')])).rejects.toMatchObject({ code: 'format' });
    expect(broken.getSnapshot().memory.used).toBe(0);
  });

  it('not appended: the first file only is the table when one engine is given several', async () => {
    const engine = await open([file('a\n1\n', 'one.csv'), file('a\n2\n', 'two.csv')]);
    expect(engine.getSnapshot().columns.map((c) => c.key)).toEqual(['a']);
    expect(await cells(engine)).toEqual([['1'], ['2']]); // still read as segments, just without a File column
  });
});

describe('encodings', () => {
  it('reads UTF-8 with a mark and UTF-16 with a mark, both byte orders', async () => {
    const text = 'name,city\nZoë,Zürich\n日本,東京\n';
    const utf8 = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode(text)]);
    const le = new Uint8Array(2 + text.length * 2);
    const be = new Uint8Array(2 + text.length * 2);
    le.set([0xff, 0xfe]);
    be.set([0xfe, 0xff]);
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      le[2 + i * 2] = c & 255;
      le[3 + i * 2] = c >> 8;
      be[2 + i * 2] = c >> 8;
      be[3 + i * 2] = c & 255;
    }
    for (const bytes of [utf8, le, be]) {
      const engine = await open([file(bytes)]);
      expect(engine.getSnapshot().columns.map((c) => c.key)).toEqual(['name', 'city']);
      expect(await cells(engine)).toEqual([['Zoë', 'Zürich'], ['日本', '東京']]);
    }
  });

  it('refuses UTF-16 without a mark, and UTF-16 too large to convert, with a clear message', async () => {
    const unmarked = new Uint8Array(200);
    for (let i = 0; i < 200; i += 2) unmarked[i] = 'a,b\n1,2\n'.charCodeAt((i / 2) % 8);
    await expect(new Engine().open([file(unmarked)])).rejects.toMatchObject({ code: 'encoding', message: expect.stringContaining('without a byte order mark') });
    const huge = new Uint8Array(65 * 1024 * 1024);
    huge.set([0xff, 0xfe]);
    await expect(new Engine().open([file(huge)])).rejects.toMatchObject({ code: 'encoding', message: expect.stringContaining('64 MB') });
  });
});

describe('row identity', () => {
  it('uses an id column when asked, and reports repeated and missing ids', async () => {
    const engine = await open([file('sku,qty\nA1,5\nB2,6\nA1,7\n,8\nC3,9\n')], { idColumn: 'sku' });
    const rows = await all(engine);
    expect(rows.rows.map((r) => r.id)).toEqual(['A1', 'B2', 'A1', '', 'C3']);
    const issues = engine.getSnapshot().issues;
    expect(issues.counts).toEqual({ 'duplicate-id': 1, 'missing-id': 1 });
    expect(issues.items.find((i) => i.kind === 'duplicate-id')).toMatchObject({ record: 3, column: 'sku' });
    const page = await engine.getRows({}, { offset: 0, limit: 5, columns: ['qty'] });
    expect(page.rows.map((r) => [r.id, r.cells])).toEqual([['A1', ['5']], ['B2', ['6']], ['A1', ['7']], ['', ['8']], ['C3', ['9']]]);
    expect(engine.getSnapshot().memory.used).toBeLessThan(10_000);
    engine.dispose();
    await expect(new Engine({ idColumn: 'nope' }).open([file('a\n1\n')])).rejects.toMatchObject({ code: 'invalid-query' });
  });

  it('keeps ids stable through sorting, filtering and edits', async () => {
    const engine = await open([file('n\n3\n1\n2\n')], { columns: { n: 'integer' } });
    const sorted = (await all(engine, { sort: [{ column: 'n' }] })).rows.map((r) => [r.cells[0], r.id]);
    expect(sorted).toEqual([['1', '0:2'], ['2', '0:3'], ['3', '0:1']]);
    await engine.edit.apply([{ row: 1, column: 'n', value: '9' }]);
    expect((await all(engine, { sort: [{ column: 'n' }] })).rows.map((r) => r.id)).toEqual(['0:3', '0:1', '0:2']);
  });
});

describe('hostile files', () => {
  const refuses = async (files: File[], code: string, options: ConstructorParameters<typeof Engine>[0] = {}) => {
    const engine = new Engine(options);
    await expect(engine.open(files)).rejects.toMatchObject({ code });
    expect(engine.getSnapshot()).toMatchObject({ status: 'error', error: { code } });
    expect(engine.getSnapshot().memory.used).toBe(0);
  };

  it('stops with a named limit for a long record, too many columns, deep nesting, huge numbers and a wrong format', async () => {
    await refuses([file('a,b\n1,' + 'x'.repeat(5000) + '\n')], 'limit-record', { limits: { maxRecordBytes: 1000 } });
    await refuses([file(Array(40).fill('c').join(',') + '\n1\n')], 'limit-columns', { limits: { maxColumns: 30 } });
    await refuses([file('{"a":' + '['.repeat(100) + ']'.repeat(100) + '}\n', 'd.ndjson')], 'limit-depth');
    await refuses([file('{"a":' + '9'.repeat(1500) + '}\n', 'd.ndjson')], 'limit-number');
    await refuses([file('{"a":1}', 'd.json')], 'format');
    await refuses([file('"a,b\n1,2\n')], 'format'); // the header's quote never closes
    await refuses([file('{"a":' + '1'.repeat(3) + '}\n{"b":' + '['.repeat(70) + '1' + ']'.repeat(70) + '}\n', 'd.ndjson')], 'limit-depth');
  });

  it('names the file and the record where the problem is', async () => {
    const engine = new Engine({ limits: { maxRecordBytes: 100 } });
    const error = await engine.open([file('a\n1\n' + 'x'.repeat(500) + '\n', 'big.csv')]).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: 'limit-record', file: 'big.csv' });
    const json = await new Engine().open([file('{"a":1}\n{"a":' + '['.repeat(80) + ']'.repeat(80) + '}\n', 'deep.ndjson')]).catch((e: unknown) => e);
    expect(json).toMatchObject({ code: 'limit-depth', file: 'deep.ndjson', row: 2 });
  });

  it('keeps the first 10,000 problem details, and counts every one', async () => {
    const lines = Array.from({ length: 60_000 }, (_, i) => (i % 3 === 0 ? 'only one field' : `${i},x`));
    const engine = await open([file('a,b\n' + lines.join('\n') + '\n')]);
    const snap = engine.getSnapshot();
    expect(snap.issues.counts.ragged).toBe(20_000);
    expect(snap.issues.items.length).toBe(10_000);
    expect(snap.issues.capped).toBe(true);
    expect(snap.rowCount).toBe(40_000);
    expect(snap.incomplete).toBe(true);
    engine.dispose();
  });

  it('treats text that looks like an attack as ordinary text', async () => {
    const engine = await open([file('a,b\n"=HYPERLINK(""http://x"")","<script>alert(1)</script>"\n__proto__,constructor\n')]);
    expect(await cells(engine)).toEqual([['=HYPERLINK("http://x")', '<script>alert(1)</script>'], ['__proto__', 'constructor']]);
    const json = await open([file('{"__proto__":{"polluted":1},"constructor":"c","a":1}\n', 'd.ndjson')]);
    expect(json.getSnapshot().columns.map((c) => c.key)).toEqual(['__proto__', 'constructor', 'a']);
    expect(await cells(json)).toEqual([['{"polluted":1}', 'c', '1']]);
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('JSON: a repeated key keeps the last value, as JSON.parse does', async () => {
    const engine = await open([file('{"a":1,"a":2}\n', 'd.ndjson')]);
    expect(await cells(engine)).toEqual([['2']]);
  });

  it('a one-column CSV needs quotes for an empty value, because an empty line is skipped', async () => {
    const engine = await open([file('a\n1\n""\n2\n\n3\n')]);
    expect(await cells(engine)).toEqual([['1'], [''], ['2'], ['3']]);
    expect(engine.getSnapshot().issues.counts).toEqual({ blank: 1 });
  });
});

describe('the memory budget', () => {
  it('refuses to open a file whose positions do not fit, and leaves nothing reserved', async () => {
    const engine = new Engine({ memoryBudget: 50_000 });
    await expect(engine.open([file('a\n' + Array.from({ length: 20_000 }, (_, i) => String(i)).join('\n'))])).rejects.toMatchObject({ code: 'memory' });
    expect(engine.getSnapshot().memory.used).toBe(0);
  });

  it('reports the memory in use as columns and sorted views are built, and tells subscribers', async () => {
    const text = 'n,s\n' + Array.from({ length: 30_000 }, (_, i) => `${i},value number ${i}`).join('\n') + '\n';
    const engine = await open([file(text)]);
    const opened = engine.getSnapshot().memory.used;
    let notified = 0;
    const off = engine.subscribe(() => notified++);
    await engine.getRows({ sort: [{ column: 's' }] }, { offset: 0, limit: 1 });
    expect(engine.getSnapshot().memory.used).toBeGreaterThan(opened + 500_000);
    expect(notified).toBeGreaterThan(0);
    const settled = notified;
    await engine.getRows({ sort: [{ column: 's' }] }, { offset: 5, limit: 1 }); // nothing new was allocated
    expect(notified).toBe(settled);
    off();
    engine.dispose();
  });

  it('refuses a column or sort that does not fit, says so, and carries on working', async () => {
    const rows = 20_000;
    const text = 'n,s\n' + Array.from({ length: rows }, (_, i) => `${i},value ${i}`).join('\n') + '\n';
    const engine = await open([file(text)], { memoryBudget: 600_000, columns: { n: 'integer' } });
    const base = engine.getSnapshot().memory.used;
    await expect(all(engine, { sort: [{ column: 's' }] })).rejects.toMatchObject({ code: 'memory' });
    expect(engine.getSnapshot().memory.used).toBe(base); // the refusal left nothing reserved
    expect((await engine.getRows({}, { offset: 5, limit: 2 })).rows.map((r) => r.cells[0])).toEqual(['5', '6']);
    expect((await all(engine, { filters: [{ column: 'n', op: 'lt', value: '3' }] })).total).toBe(3);
  });

  it('drops the least recently used columns to make room, and never goes over the budget', async () => {
    const rows = 5000;
    const text = 'a,b,c,d\n' + Array.from({ length: rows }, (_, i) => `${i},${rows - i},${i % 7},${i % 11}`).join('\n') + '\n';
    const limit = 200_000; // offsets take about 40 KB + a sort needs 40 KB; each number column is 40 KB
    const engine = await open([file(text)], { memoryBudget: limit, columns: { a: 'integer', b: 'integer', c: 'integer', d: 'integer' } });
    for (const column of ['a', 'b', 'c', 'd', 'a', 'c']) {
      const result = await all(engine, { sort: [{ column, direction: 'desc' }] });
      expect(result.total).toBe(rows);
      const snap = engine.getSnapshot();
      expect(snap.memory.used).toBeLessThanOrEqual(limit);
      expect(snap.memory.peak).toBeLessThanOrEqual(limit);
    }
  });
});

describe('cancelling and asking again', () => {
  it('a burst of cancelled requests does not make the last one fail for want of memory', async () => {
    const rows = 30_000;
    const text = 'id,s\n' + Array.from({ length: rows }, (_, i) => `${i},value number ${i}`).join('\n') + '\n';
    // Building the text column reserves about 1.8 MB. Room for one build and a little more, not for two.
    const probe = await open([file(text)]);
    const base = probe.getSnapshot().memory.used;
    probe.dispose();
    // Reading takes a while, as it does for a big file in a browser, so cancelled builds are slow to notice.
    class SlowRead extends File {
      override slice(start?: number, end?: number, type?: string) {
        const part = super.slice(start, end, type);
        const read = part.arrayBuffer.bind(part);
        part.arrayBuffer = async () => {
          await new Promise((resolve) => setTimeout(resolve, 15));
          return read();
        };
        return part;
      }
    }
    const engine = await open([new SlowRead([text], 'data.csv')], { memoryBudget: base + 2_500_000 });
    let controller: AbortController | null = null;
    let last!: Promise<{ total: number }>;
    for (let i = 0; i < 40; i++) {
      controller?.abort();
      controller = new AbortController();
      last = engine.getRows({ filters: [{ column: 's', op: 'contains', value: `number ${i}` }] }, { offset: 0, limit: 1 }, { signal: controller.signal });
      last.catch(() => {});
      await yieldNow();
    }
    await expect(last).resolves.toMatchObject({ total: 111 }); // "number 39", "number 390" to "number 399", "number 3900" to "number 3999"...
    expect(engine.getSnapshot().memory.used).toBeLessThanOrEqual(engine.getSnapshot().memory.limit);
    engine.dispose();
  });
});

describe('cancelling and concurrency', () => {
  const big = () => {
    const rows = 120_000;
    return 'k,v\n' + Array.from({ length: rows }, (_, i) => `${(i * 7919) % 100_003},row ${i}`).join('\n') + '\n';
  };

  it('stops a sort soon after the request is cancelled, then answers the same request later', async () => {
    const engine = await open([file(big())], { columns: { k: 'integer' } });
    const controller = new AbortController();
    const query: Query = { sort: [{ column: 'v' }] };
    const pending = engine.getRows(query, { offset: 0, limit: 10 }, { signal: controller.signal });
    setTimeout(() => controller.abort(), 10);
    const started = performance.now();
    await expect(pending).rejects.toMatchObject({ code: 'aborted' });
    expect(performance.now() - started).toBeLessThan(300);
    const again = await engine.getRows(query, { offset: 0, limit: 3 });
    expect(again.rows.map((r) => r.cells[1])).toEqual(['row 0', 'row 1', 'row 10']);
    expect(engine.getSnapshot().memory.used).toBeLessThan(engine.getSnapshot().memory.limit);
  });

  it('answers 100 overlapping filter changes, each with its own result and none mixed up', async () => {
    const random = rng(77);
    const engine = await open([file('n,t\n' + Array.from({ length: 30_000 }, (_, i) => `${i},t${i % 9}`).join('\n') + '\n')], { columns: { n: 'integer' } });
    const requests = Array.from({ length: 100 }, (_, i) => {
      const bound = Math.floor(random() * 30_000);
      const controller = new AbortController();
      const query: Query = { filters: [{ column: 'n', op: 'lt', value: String(bound) }, ...(i % 3 === 0 ? [{ column: 't', op: 'equals' as const, value: `t${i % 9}` }] : [])], sort: i % 2 ? [{ column: 'n', direction: 'desc' }] : [] };
      const expected = bound - (i % 3 === 0 ? 0 : 0);
      return { i, bound, controller, query, expected, promise: engine.getRows(query, { offset: 0, limit: 5 }, { signal: controller.signal }).then((r) => ({ ok: true as const, r }), (e: unknown) => ({ ok: false as const, e })) };
    });
    // the page cancels most of them, as a user typing would
    for (const req of requests) if (req.i % 4 !== 0) setTimeout(() => req.controller.abort(), req.i % 7);
    const results = await Promise.all(requests.map((r) => r.promise));
    let answered = 0;
    results.forEach((result, k) => {
      const req = requests[k]!;
      if (!result.ok) return void expect(result.e).toMatchObject({ code: 'aborted' });
      answered++;
      let total = 0;
      for (let n = 0; n < 30_000; n++) if (n < req.bound && (req.i % 3 !== 0 || n % 9 === req.i % 9)) total++;
      expect(result.r.total, `request ${req.i}`).toBe(total);
      if (req.i % 2) expect(result.r.rows.map((x) => Number(x.cells[0]))).toEqual(Array.from({ length: Math.min(5, total) }, (_, j) => {
        let seen = 0;
        for (let n = req.bound - 1; n >= 0; n--) if (req.i % 3 !== 0 || n % 9 === req.i % 9) if (seen++ === j) return n;
        return -1;
      }));
    });
    expect(answered).toBeGreaterThanOrEqual(25); // the ones nobody cancelled
    expect(engine.getSnapshot().memory.used).toBeLessThanOrEqual(engine.getSnapshot().memory.limit);
  });
});

describe('column types after opening', () => {
  it('changes how a column sorts, bumps the revision, and rebuilds from the same text', async () => {
    const engine = await open([file('n\n10\n9\n100\n')]);
    expect((await cells(engine, { sort: [{ column: 'n', collation: 'code' }] })).map((r) => r[0])).toEqual(['10', '100', '9']);
    const revision = engine.getSnapshot().revision;
    await engine.setColumnType('n', 'integer');
    expect(engine.getSnapshot().revision).toBeGreaterThan(revision);
    expect(engine.getSnapshot().columns[0]).toMatchObject({ type: 'integer' });
    expect((await cells(engine, { sort: [{ column: 'n' }] })).map((r) => r[0])).toEqual(['9', '10', '100']);
    await engine.setColumnType('n', { type: 'decimal', scale: 1 });
    expect(engine.getSnapshot().columns[0]).toMatchObject({ type: 'decimal', scale: 1 });
    expect((await engine.stats('n', {})).sum).toBe('119.0');
    await expect(engine.setColumnType('n', { type: 'decimal', scale: 99 })).rejects.toMatchObject({ code: 'invalid-query' });
    await expect(engine.setColumnType('nope', 'integer')).rejects.toMatchObject({ code: 'invalid-query' });
  });

  it('flags floating times that fall in a clock change, when a time zone is declared', async () => {
    const engine = await open([file('t\n2026-03-08T02:30:00\n2026-11-01T01:30:00\n2026-07-01T12:00:00\n')], { columns: { t: { type: 'date', timeZone: 'America/New_York' } } });
    await all(engine, { sort: [{ column: 't' }] });
    expect(engine.getSnapshot().warnings).toEqual({ t: 2 });
    await engine.setColumnType('t', 'date');
    expect(engine.getSnapshot().warnings).toEqual({});
  });

  it('offers a type for what the values look like, and keeps what is declared', async () => {
    const engine = await open([file('a,b,c,d\n1,1.50,2026-01-05,true\n2,2.25,2026-02-05,false\n')], { columns: { a: 'text' } });
    expect(engine.getSnapshot().columns.map((c) => c.suggestion)).toEqual([
      { type: 'integer', reason: expect.any(String) },
      { type: 'decimal', scale: 2, reason: expect.any(String) },
      { type: 'date', reason: expect.any(String) },
      { type: 'boolean', reason: expect.any(String) },
    ]);
    expect(engine.getSnapshot().columns[0]!.type).toBe('text'); // declared, not replaced
  });
});

describe('being disposed', () => {
  it('rejects everything afterwards, and gives all memory back, 50 times over', async () => {
    for (let i = 0; i < 50; i++) {
      const engine = await open([file('a,b\n1,2\n3,4\n')], { columns: { a: 'integer' } });
      await all(engine, { sort: [{ column: 'a' }] });
      await engine.edit.apply([{ row: 0, column: 'b', value: 'x' }]);
      const budget = (engine as unknown as { budget: { accounted: number } }).budget;
      expect(budget.accounted).toBeGreaterThan(0);
      engine.dispose();
      expect(budget.accounted).toBe(0);
      await expect(all(engine)).rejects.toMatchObject({ code: 'disposed' });
      await expect(engine.edit.undo()).rejects.toMatchObject({ code: 'disposed' });
      expect(() => engine.export({})).toThrow(DataError);
      engine.dispose(); // twice is fine
    }
  });

  it('stops an open in progress, and gives its memory back', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    class SlowFile extends File {
      override stream() {
        const reader = super.stream().getReader();
        return new ReadableStream<Uint8Array<ArrayBuffer>>({
          async pull(controller) {
            await gate;
            const { value, done } = await reader.read();
            if (done) controller.close();
            else controller.enqueue(value);
          },
        });
      }
    }
    const engine = new Engine();
    const opening = engine.open([new SlowFile(['a\n' + Array.from({ length: 50_000 }, (_, i) => String(i)).join('\n')], 'slow.csv')]);
    await new Promise((r) => setTimeout(r, 5));
    engine.dispose();
    release();
    await expect(opening).rejects.toMatchObject({ code: 'aborted' });
    expect((engine as unknown as { budget: { accounted: number } }).budget.accounted).toBe(0);
  });

  it('tells listeners about every change, and a listener can leave', async () => {
    const engine = new Engine();
    const seen: string[] = [];
    const off = engine.subscribe(() => seen.push(engine.getSnapshot().status));
    await engine.open([file('a\n1\n')]);
    expect(seen[0]).toBe('opening');
    expect(seen.at(-1)).toBe('ready');
    const first = engine.getSnapshot();
    expect(engine.getSnapshot()).toBe(first); // stable between changes
    off();
    const count = seen.length;
    await engine.edit.apply([{ row: 0, column: 'a', value: 'x' }]);
    expect(seen.length).toBe(count);
  });
});

describe('errors and helpers', () => {
  it('cross a boundary as plain data and come back as errors', () => {
    const info = toErrorInfo(new DataError('limit-record', 'too long', { file: 'a.csv', row: 4, column: 'c' }));
    expect(info).toEqual({ code: 'limit-record', message: 'too long', file: 'a.csv', row: 4, column: 'c' });
    expect(JSON.parse(JSON.stringify(info))).toEqual(info);
    const back = fromErrorInfo(info);
    expect(back).toBeInstanceOf(DataError);
    expect(back).toMatchObject(info);
    expect(toErrorInfo(new Error('plain'))).toMatchObject({ code: 'worker-error', message: 'plain' });
    expect(toErrorInfo('text')).toMatchObject({ code: 'worker-error' });
    expect(new WorkerTerminatedError()).toMatchObject({ code: 'worker-terminated' });
  });

  it('can yield to the event loop without setImmediate', async () => {
    vi.stubGlobal('setImmediate', undefined);
    try {
      await yieldNow();
      await Promise.all([yieldNow(), yieldNow()]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
