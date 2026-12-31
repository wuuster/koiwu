import Papa from 'papaparse';
import { describe, expect, it, vi } from 'vitest';
import type { MemoryBudget } from './budget';
import { Engine } from './engine';
import type { AggregateSpec, ColumnSpec, ColumnType, Query } from '../types';
import { pick, randomRecord, rng, writeCsv } from '../test-support/random';

const file = (text: string, name = 'data.csv') => new File([text], name);
const open = async (text: string, options: ConstructorParameters<typeof Engine>[0] = {}, name = 'data.csv') => {
  const engine = new Engine(options);
  await engine.open([file(text, name)]);
  return engine;
};
const all = (engine: Engine, query = {}) => engine.getRows(query, { offset: 0, limit: 10_000 });
const cells = async (engine: Engine, query = {}) => (await all(engine, query)).rows.map((r) => r.cells);

describe('opening and reading', () => {
  it('reads a small CSV: header, columns, rows, ids and counts', async () => {
    const engine = await open('name,age\nAnn,30\nBo,25\n');
    const snap = engine.getSnapshot();
    expect(snap.status).toBe('ready');
    expect(snap.columns.map((c) => [c.key, c.header, c.type])).toEqual([['name', 'name', 'text'], ['age', 'age', 'text']]);
    expect(snap.rowCount).toBe(2);
    expect(snap.files[0]).toMatchObject({ name: 'data.csv', format: 'csv', records: 2, rows: 2, rejected: 0 });
    expect(snap.incomplete).toBe(false);
    const rows = await all(engine);
    expect(rows).toMatchObject({ total: 2, offset: 0, columns: ['name', 'age'] });
    expect(rows.rows.map((r) => [r.row, r.id, r.record, r.cells])).toEqual([[0, '0:1', 1, ['Ann', '30']], [1, '0:2', 2, ['Bo', '25']]]);
    expect(engine.getSnapshot().columns[1]!.suggestion).toMatchObject({ type: 'integer' });
    engine.dispose();
  });

  it('pages: any window, any columns, in the order asked', async () => {
    const text = 'a,b,c\n' + Array.from({ length: 25 }, (_, i) => `${i},x${i},y${i}`).join('\n');
    const engine = await open(text);
    const page = await engine.getRows({}, { offset: 20, limit: 10, columns: ['c', 'a'] });
    expect(page.total).toBe(25);
    expect(page.rows.map((r) => r.cells)).toEqual([['y20', '20'], ['y21', '21'], ['y22', '22'], ['y23', '23'], ['y24', '24']]);
    expect((await engine.getRows({}, { offset: 99, limit: 10 })).rows).toEqual([]);
    await expect(engine.getRows({}, { offset: 0, limit: 10_001 })).rejects.toMatchObject({ code: 'invalid-query' });
    await expect(engine.getRows({}, { offset: -1, limit: 1 })).rejects.toMatchObject({ code: 'invalid-query' });
    await expect(engine.getRows({}, { offset: 0, limit: 1, columns: ['nope'] })).rejects.toMatchObject({ code: 'invalid-query', column: 'nope' });
    engine.dispose();
  });

  it('keeps leading zeros, quotes, newlines and unicode exactly as written', async () => {
    const engine = await open('id,note\n007,"line1\nline2"\n0012,"say ""hi"""\n,日本語 é\n');
    expect(await cells(engine)).toEqual([['007', 'line1\nline2'], ['0012', 'say "hi"'], ['', '日本語 é']]);
    expect(engine.getSnapshot().columns[0]!.suggestion).toBeUndefined(); // a column of 007, 0012 is never offered as numbers
    engine.dispose();
  });

  it('leaves out malformed records, counts them, and says the table is incomplete', async () => {
    const engine = await open('a,b\n1,2\n3\n4,5\n6,7,8\n9,10\n');
    const snap = engine.getSnapshot();
    expect(snap.rowCount).toBe(3);
    expect(snap.incomplete).toBe(true);
    expect(snap.files[0]).toMatchObject({ records: 5, rows: 3, rejected: 2 });
    expect(snap.issues.counts).toEqual({ ragged: 2 });
    expect(snap.issues.items.map((i) => i.record)).toEqual([2, 4]);
    const rows = await all(engine);
    expect(rows.rows.map((r) => [r.record, r.cells])).toEqual([[1, ['1', '2']], [3, ['4', '5']], [5, ['9', '10']]]);
    engine.dispose();
  });

  it('refuses what is not CSV, and what is empty, and shows the error', async () => {
    const engine = new Engine();
    await expect(engine.open([file(['a,b,c', ...Array.from({ length: 30 }, () => 'x')].join('\n'))])).rejects.toMatchObject({ code: 'not-csv' });
    expect(engine.getSnapshot()).toMatchObject({ status: 'error', error: { code: 'not-csv' } });
    expect(engine.getSnapshot().memory.used).toBe(0); // nothing left reserved
    await expect(new Engine().open([file('')])).rejects.toMatchObject({ code: 'format' });
    await expect(new Engine().open([])).rejects.toMatchObject({ code: 'format' });
  });

  it('reads NDJSON and JSON arrays, keeping the text of numbers and nested values', async () => {
    const records = ['{"id":1,"name":"Ann","amount":12345678901234567890.123456789,"tags":["a","b"],"ok":true}', '{"id":2,"name":"Bo","amount":0.10,"extra":null}', '{"name":"Cy","id":3}'];
    for (const [text, name] of [[records.join('\n') + '\n', 'd.ndjson'], [`[${records.join(',\n')}]`, 'd.json']] as const) {
      const engine = await open(text, {}, name);
      const snap = engine.getSnapshot();
      expect(snap.columns.map((c) => c.key)).toEqual(['id', 'name', 'amount', 'tags', 'ok', 'extra']);
      expect(await cells(engine)).toEqual([
        ['1', 'Ann', '12345678901234567890.123456789', '["a","b"]', 'true', ''],
        ['2', 'Bo', '0.10', '', '', ''],
        ['3', 'Cy', '', '', '', ''],
      ]);
      engine.dispose();
    }
  });

  it('leaves out JSON records that are not valid or not objects, and notes a cut-off array', async () => {
    const engine = await open('{"a":1}\nnot json\n[1,2]\n{"a":2}\n', {}, 'd.ndjson');
    expect(engine.getSnapshot().issues.counts).toEqual({ 'invalid-record': 1, 'not-object': 1 });
    expect((await cells(engine))).toEqual([['1'], ['2']]);
    expect(engine.getSnapshot().incomplete).toBe(true);
    const cut = await open('[{"a":1},{"a":2},{"a"', {}, 'd.json');
    expect(cut.getSnapshot().issues.counts).toEqual({ truncated: 1 });
    expect(cut.getSnapshot().incomplete).toBe(true);
    expect((await cells(cut))).toEqual([['1'], ['2']]);
  });

  it('finds delimiters and formats by itself, and by name', async () => {
    expect(await cells(await open('a;b\n1;2\n'))).toEqual([['1', '2']]);
    expect(await cells(await open('a\tb\n1\t2\n', {}, 'x.tsv'))).toEqual([['1', '2']]);
    expect(await cells(await open('a|b\n1|2\n3|4\n'))).toEqual([['1', '2'], ['3', '4']]);
    expect(await cells(await open('"a;b",c\n"x;y",z\n'))).toEqual([['x;y', 'z']]); // a delimiter inside quotes is not one
    expect(await cells(await open('a,b\n1,2\n', { delimiter: ',' }, 'noextension'))).toEqual([['1', '2']]);
  });

  it('handles a file with no header, repeated headers and empty headers', async () => {
    const plain = await open('1,2\n3,4\n', { header: false });
    expect(plain.getSnapshot().columns.map((c) => c.key)).toEqual(['Column 1', 'Column 2']);
    expect(await cells(plain)).toEqual([['1', '2'], ['3', '4']]);
    const dupes = await open('a,a,,b\n1,2,3,4\n');
    expect(dupes.getSnapshot().columns.map((c) => c.key)).toEqual(['a#0', 'a#1', 'Column 3', 'b']);
    expect(dupes.getSnapshot().issues.counts).toEqual({ 'empty-header': 1, 'duplicate-header': 1 });
    expect(await cells(dupes)).toEqual([['1', '2', '3', '4']]);
    const rows = await dupes.getRows({}, { offset: 0, limit: 5, columns: ['a#1', 'b'] });
    expect(rows.rows[0]!.cells).toEqual(['2', '4']);
  });

  it('serves the first rows while the rest of a large file is still being indexed', async () => {
    const text = 'n,v\n' + Array.from({ length: 60_000 }, (_, i) => `${i},value number ${i}`).join('\n') + '\n';
    expect(text.length).toBeGreaterThan(1024 * 1024);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    class SlowFile extends File {
      // The real stream, but nothing flows until the gate opens.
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
    const opening = engine.open([new SlowFile([text], 'big.csv')]);
    for (let i = 0; i < 200 && engine.getSnapshot().columns.length === 0; i++) await new Promise((r) => setTimeout(r, 5));
    expect(engine.getSnapshot()).toMatchObject({ status: 'opening' });
    expect(engine.getSnapshot().columns.map((c) => c.key)).toEqual(['n', 'v']);
    const previewRevision = engine.getSnapshot().revision;
    expect(previewRevision).toBeGreaterThan(0); // rows that were asked for before the preview existed are now out of date
    const early = await engine.getRows({}, { offset: 2, limit: 2 });
    expect(early.partial).toBe(true);
    expect(early.rows.map((r) => r.cells)).toEqual([['2', 'value number 2'], ['3', 'value number 3']]);
    expect((await engine.getRows({ search: 'x' }, { offset: 0, limit: 2 })).rows).toEqual([]); // a query cannot be answered yet
    release();
    await opening;
    expect(engine.getSnapshot()).toMatchObject({ status: 'ready', rowCount: 60_000 });
    expect(engine.getSnapshot().revision).toBeGreaterThan(previewRevision);
    const done = await engine.getRows({}, { offset: 59_999, limit: 5 });
    expect(done.partial).toBeUndefined();
    expect(done.rows.map((r) => r.cells)).toEqual([['59999', 'value number 59999']]);
    engine.dispose();
  });
});

describe('random files read back exactly', () => {
  it('CSV in three delimiters, both line endings, with and without a final newline (150 files)', async () => {
    const random = rng(31);
    for (let n = 0; n < 150; n++) {
      const delimiter = pick(random, [',', ';', '\t']);
      const fieldCount = 2 + Math.floor(random() * 5);
      const doc = writeCsv(random, { delimiter, newline: pick(random, ['\n', '\r\n']), fieldCount, recordCount: 1 + Math.floor(random() * 40), finalNewline: random() < 0.5 });
      const header = Array.from({ length: fieldCount }, (_, i) => `h${i}`).join(delimiter);
      const engine = await open(`${header}\n${doc.text}`, { delimiter });
      expect(await cells(engine), `file ${n}`).toEqual(doc.records);
      expect(engine.getSnapshot().issues.counts).toEqual({});
      engine.dispose();
    }
  });

  it('NDJSON and JSON arrays, with nested values and numbers kept as written (100 files)', async () => {
    const random = rng(32);
    const show = (v: unknown): string => (v === undefined || v === null ? '' : typeof v === 'string' ? v : typeof v === 'object' ? JSON.stringify(v) : String(v));
    for (let n = 0; n < 100; n++) {
      const records = Array.from({ length: 1 + Math.floor(random() * 25) }, () => randomRecord(random));
      const columns = ['id', 'name', 'tags', 'nested'] as const;
      const expected = records.map((r) => columns.map((c) => show(r[c])));
      const ndjson = records.map((r) => JSON.stringify(r)).join(pick(random, ['\n', '\r\n'])) + (random() < 0.5 ? '\n' : '');
      const array = '[' + records.map((r) => JSON.stringify(r)).join(pick(random, [',', ',\n', ' , '])) + ']';
      for (const [text, name] of [[ndjson, 'd.ndjson'], [array, 'd.json']] as const) {
        const engine = await open(text, {}, name);
        const rows = await engine.getRows({}, { offset: 0, limit: 100, columns: [...columns] });
        expect(rows.rows.map((r) => r.cells), `${name} ${n}`).toEqual(expected);
        engine.dispose();
      }
    }
  });
});

describe('sorting, filtering and searching match a plain reference', () => {
  const types: Array<[string, ColumnSpec | ColumnType]> = [['num', 'number'], ['int', 'integer'], ['dec', { type: 'decimal', scale: 2 }], ['flag', 'boolean'], ['day', 'date'], ['word', 'text']];

  function table(seed: number, n: number) {
    const random = rng(seed);
    return Array.from({ length: n }, (_, i) => [
      random() < 0.1 ? '' : String(Math.floor(random() * 40) - 20) + (random() < 0.3 ? '.5' : ''),
      random() < 0.1 ? 'bad' : String(Math.floor(random() * 30)),
      random() < 0.1 ? '' : (Math.floor(random() * 5000) / 100).toFixed(2),
      pick(random, ['true', 'false', '', 'yes']),
      pick(random, ['2026-01-05', '2026-12-31', '2025-06-15T10:00:00Z', '2026-02-30', '']),
      pick(random, ['pear', 'Apple', 'apple', 'banana', '', 'é', 'cherry']) + (i % 7 === 0 ? ' x' : ''),
    ]);
  }
  const csv = (rows: string[][]) => 'num,int,dec,flag,day,word\n' + rows.map((r) => r.join(',')).join('\n') + '\n';
  const openTyped = (rows: string[][]) => open(csv(rows), { columns: Object.fromEntries(types) });

  it('sorts every type, ascending and descending, stably, with missing and invalid last', async () => {
    const rows = table(21, 400);
    const engine = await openTyped(rows);
    const number = (s: string) => (s === '' || Number.isNaN(Number(s)) ? null : Number(s));
    const keyOf: Record<string, (s: string) => number | null> = {
      num: number,
      int: (s) => (/^[0-9]+$/.test(s) ? Number(s) : null),
      dec: number,
      flag: (s) => (s === 'true' || s === 'yes' ? 1 : s === 'false' ? 0 : null),
      day: (s) => (s === '2026-01-05' ? 1 : s === '2026-12-31' ? 3 : s === '2025-06-15T10:00:00Z' ? 0.5 : null),
    };
    const index: Record<string, number> = { num: 0, int: 1, dec: 2, flag: 3, day: 4 };
    for (const column of Object.keys(keyOf)) {
      for (const direction of ['asc', 'desc'] as const) {
        const sign = direction === 'asc' ? 1 : -1;
        const keys = rows.map((r) => keyOf[column]!(r[index[column]!]!));
        const expected = rows.map((_, i) => i).sort((a, b) => {
          const x = keys[a]!;
          const y = keys[b]!;
          if (x === null || y === null) return x === y ? a - b : x === null ? 1 : -1;
          return x === y ? a - b : x < y ? -sign : sign;
        });
        const got = (await all(engine, { sort: [{ column, direction }] })).rows.map((r) => r.row);
        expect(got, `${column} ${direction}`).toEqual(expected);
      }
    }
    engine.dispose();
  });

  it('sorts text by locale, by code, and naturally; sorts by several columns', async () => {
    const engine = await open('w,n\nb,2\na,1\nB,3\na,0\nitem 10,5\nitem 2,6\n', { columns: { n: 'integer' } });
    const words = async (sort: object) => (await cells(engine, { sort })).map((r) => r[0]);
    expect(await words([{ column: 'w' }])).toEqual(['a', 'a', 'b', 'B', 'item 10', 'item 2']);
    expect(await words([{ column: 'w', collation: 'code' }])).toEqual(['B', 'a', 'a', 'b', 'item 10', 'item 2']);
    expect(await words([{ column: 'w', collation: 'natural' }])).toEqual(['a', 'a', 'b', 'B', 'item 2', 'item 10']);
    expect((await cells(engine, { sort: [{ column: 'w' }, { column: 'n', direction: 'desc' }] })).map((r) => r.join(':'))).toEqual(['a:1', 'a:0', 'b:2', 'B:3', 'item 10:5', 'item 2:6']);
    engine.dispose();
  });

  it('filters every way, and combines filters and search', async () => {
    const rows = table(22, 500);
    const engine = await openTyped(rows);
    const count = async (query: object) => (await all(engine, query)).total;
    const ref = (test: (r: string[]) => boolean) => rows.filter(test).length;
    const num = (s: string) => (s === '' || Number.isNaN(Number(s)) ? NaN : Number(s));
    expect(await count({ filters: [{ column: 'num', op: 'gt', value: '3' }] })).toBe(ref((r) => num(r[0]!) > 3));
    expect(await count({ filters: [{ column: 'num', op: 'between', value: '-5', value2: '5' }] })).toBe(ref((r) => num(r[0]!) >= -5 && num(r[0]!) <= 5));
    expect(await count({ filters: [{ column: 'num', op: 'eq', value: '0.5' }] })).toBe(ref((r) => num(r[0]!) === 0.5));
    expect(await count({ filters: [{ column: 'num', op: 'ne', value: '0.5' }] })).toBe(ref((r) => !Number.isNaN(num(r[0]!)) && num(r[0]!) !== 0.5));
    expect(await count({ filters: [{ column: 'num', op: 'isMissing' }] })).toBe(ref((r) => r[0] === ''));
    expect(await count({ filters: [{ column: 'int', op: 'isInvalid' }] })).toBe(ref((r) => r[1] === 'bad'));
    expect(await count({ filters: [{ column: 'int', op: 'in', values: ['1', '2', '3'] }] })).toBe(ref((r) => ['1', '2', '3'].includes(r[1]!)));
    expect(await count({ filters: [{ column: 'dec', op: 'gte', value: '25.00' }] })).toBe(ref((r) => r[2] !== '' && Number(r[2]) >= 25));
    expect(await count({ filters: [{ column: 'flag', op: 'isTrue' }] })).toBe(ref((r) => r[3] === 'true' || r[3] === 'yes'));
    expect(await count({ filters: [{ column: 'flag', op: 'isFalse' }] })).toBe(ref((r) => r[3] === 'false'));
    expect(await count({ filters: [{ column: 'day', op: 'lt', value: '2026-01-01' }] })).toBe(ref((r) => r[4] === '2025-06-15T10:00:00Z'));
    expect(await count({ filters: [{ column: 'word', op: 'contains', value: 'APP' }] })).toBe(ref((r) => /app/i.test(r[5]!)));
    expect(await count({ filters: [{ column: 'word', op: 'contains', value: 'APP', caseSensitive: true }] })).toBe(0);
    expect(await count({ filters: [{ column: 'word', op: 'startsWith', value: 'ap' }] })).toBe(ref((r) => /^ap/i.test(r[5]!)));
    expect(await count({ filters: [{ column: 'word', op: 'endsWith', value: ' x' }] })).toBe(ref((r) => r[5]!.endsWith(' x')));
    expect(await count({ filters: [{ column: 'word', op: 'equals', value: 'apple' }] })).toBe(ref((r) => r[5]!.toLowerCase() === 'apple'));
    expect(await count({ filters: [{ column: 'word', op: 'isMissing' }] })).toBe(ref((r) => r[5] === ''));
    expect(await count({ filters: [{ column: 'word', op: 'contains', value: 'a', not: true }] })).toBe(ref((r) => !r[5]!.toLowerCase().includes('a')));
    expect(await count({ filters: [{ column: 'num', op: 'gt', value: '3' }, { column: 'word', op: 'contains', value: 'a' }] })).toBe(ref((r) => num(r[0]!) > 3 && r[5]!.toLowerCase().includes('a')));
    expect(await count({ search: 'BANAN' })).toBe(ref((r) => r.some((c) => c.toLowerCase().includes('banan'))));
    expect(await count({ search: 'banan', filters: [{ column: 'num', op: 'gt', value: '0' }] })).toBe(ref((r) => num(r[0]!) > 0 && r.some((c) => c.toLowerCase().includes('banan'))));
    expect(await count({ search: ',' })).toBe(0); // the delimiter is not part of any cell
    engine.dispose();
  });

  it('filters the remaining ways: has a value, one of a list of words, a boolean by name, up to and including', async () => {
    const rows = table(25, 400);
    const engine = await openTyped(rows);
    const count = async (query: object) => (await all(engine, query)).total;
    const ref = (test: (r: string[]) => boolean) => rows.filter(test).length;
    const num = (s: string) => (s === '' || Number.isNaN(Number(s)) ? NaN : Number(s));
    expect(await count({ filters: [{ column: 'num', op: 'isPresent' }] })).toBe(ref((r) => r[0] !== ''));
    expect(await count({ filters: [{ column: 'int', op: 'isPresent' }] })).toBe(ref((r) => r[1] !== '' && r[1] !== 'bad'));
    expect(await count({ filters: [{ column: 'word', op: 'isPresent' }] })).toBe(ref((r) => r[5] !== ''));
    expect(await count({ filters: [{ column: 'word', op: 'in', values: ['PEAR', 'cherry', 'é'] }] })).toBe(ref((r) => ['pear', 'cherry', 'é'].includes(r[5]!.toLowerCase())));
    expect(await count({ filters: [{ column: 'word', op: 'in', values: [] }] })).toBe(0);
    expect(await count({ filters: [{ column: 'flag', op: 'eq', value: 'true' }] })).toBe(ref((r) => r[3] === 'true' || r[3] === 'yes'));
    expect(await count({ filters: [{ column: 'flag', op: 'ne', value: 'true' }] })).toBe(ref((r) => r[3] === 'false'));
    expect(await count({ filters: [{ column: 'flag', op: 'equals', value: 'no' }] })).toBe(ref((r) => r[3] === 'false'));
    expect(await count({ filters: [{ column: 'num', op: 'lt', value: '0' }] })).toBe(ref((r) => num(r[0]!) < 0));
    expect(await count({ filters: [{ column: 'num', op: 'lte', value: '0' }] })).toBe(ref((r) => num(r[0]!) <= 0));
    expect(await count({ filters: [{ column: 'dec', op: 'lte', value: '10.00' }] })).toBe(ref((r) => r[2] !== '' && Number(r[2]) <= 10));
    expect(await count({ filters: [{ column: 'day', op: 'lte', value: '2026-01-05' }] })).toBe(ref((r) => r[4] === '2026-01-05' || r[4] === '2025-06-15T10:00:00Z'));
    expect(await count({ filters: [{ column: 'num', op: 'isPresent', not: true }] })).toBe(ref((r) => r[0] === ''));
    engine.dispose();
  });

  it('stops a filter that is cancelled part way, and a later one still works', async () => {
    const rows = Array.from({ length: 200_000 }, (_, i) => `${i},${i % 97}`);
    const engine = await open('id,k\n' + rows.join('\n') + '\n', { columns: { k: 'integer' } });
    const controller = new AbortController();
    const slow = engine.getRows({ filters: [{ column: 'k', op: 'gt', value: '10' }] }, { offset: 0, limit: 5 }, { signal: controller.signal });
    controller.abort();
    await expect(slow).rejects.toMatchObject({ code: 'aborted' });
    expect((await engine.getRows({ filters: [{ column: 'k', op: 'eq', value: '0' }] }, { offset: 0, limit: 5 })).total).toBe(Math.ceil(200_000 / 97));
    engine.dispose();
  });

  it('sorts and filters together, and pages through the result', async () => {
    const rows = table(23, 300);
    const engine = await openTyped(rows);
    const query: Query = { filters: [{ column: 'int', op: 'lt', value: '10' }], sort: [{ column: 'dec', direction: 'desc' }] };
    const full = await all(engine, query);
    const second = await engine.getRows(query, { offset: 20, limit: 20 });
    expect(second.rows.map((r) => r.row)).toEqual(full.rows.slice(20, 40).map((r) => r.row));
    expect(full.rows.every((r) => Number(r.cells[1]) < 10)).toBe(true);
    const decs = full.rows.map((r) => (r.cells[2] === '' ? null : Number(r.cells[2])));
    const present = decs.filter((d): d is number => d !== null);
    expect(present).toEqual([...present].sort((a, b) => b - a));
    expect(decs.slice(present.length).every((d) => d === null)).toBe(true);
    engine.dispose();
  });

  it('says clearly when a filter cannot apply', async () => {
    const engine = await openTyped(table(24, 20));
    const fails = (filter: object) => expect(all(engine, { filters: [filter] })).rejects.toMatchObject({ code: 'invalid-query' });
    await fails({ column: 'word', op: 'gt', value: 'a' });
    await fails({ column: 'num', op: 'contains', value: '1' });
    await fails({ column: 'num', op: 'gt', value: 'abc' });
    await fails({ column: 'num', op: 'gt' });
    await fails({ column: 'dec', op: 'eq', value: '1.234' });
    await fails({ column: 'flag', op: 'gt', value: 'true' });
    await fails({ column: 'nope', op: 'eq', value: '1' });
    await fails({ column: 'word', op: 'contains' });
    await fails({ column: 'num', op: 'between', value: '1' });
    await expect(all(engine, { sort: [{ column: 'nope' }] })).rejects.toMatchObject({ code: 'invalid-query' });
    engine.dispose();
  });
});

describe('exact numbers', () => {
  it('sums a column of decimals exactly, past the point a double goes wrong', async () => {
    const values = ['0.1', '0.2', '99999999999999999999.99', '-0.01', '""', 'x', '12345678901234567890.12'];
    const engine = await open('amount\n' + values.join('\n') + '\n', { columns: { amount: { type: 'decimal', scale: 2 } } });
    const stats = await engine.stats('amount', {});
    expect(stats).toMatchObject({ count: 5, missing: 1, invalid: 1, sum: '112345678901234567890.40', min: '-0.01', max: '99999999999999999999.99' });
    expect(stats.mean).toBe('22469135780246913578.080000');
    expect(0.1 + 0.2).not.toBe(0.3);
    engine.dispose();
  });

  it('a decimal declared without a scale takes the most places in its first rows, and never fewer than 2', async () => {
    const amounts = ['12.3456', '0.0001', '7', '-3.5', '100.1200'];
    const engine = await open('amount\n' + amounts.join('\n') + '\n', { columns: { amount: 'decimal' } });
    expect(engine.getSnapshot().columns[0]).toMatchObject({ type: 'decimal', scale: 4 });
    expect(await engine.stats('amount', {})).toMatchObject({ count: 5, invalid: 0, sum: '115.9657' });
    const short = await open('amount\n1.5\n2\n', { columns: { amount: { type: 'decimal' } } });
    expect(short.getSnapshot().columns[0]).toMatchObject({ type: 'decimal', scale: 2 }); // as before: values that were valid stay valid
    expect(await short.stats('amount', {})).toMatchObject({ invalid: 0, sum: '3.50' });
    engine.dispose();
    short.dispose();
  });

  it('a decimal set without a scale after opening also takes its scale from the first rows', async () => {
    const engine = await open('amount\n1.125\n2.5\n');
    await engine.setColumnType('amount', 'decimal');
    expect(engine.getSnapshot().columns[0]).toMatchObject({ type: 'decimal', scale: 3 });
    expect(await engine.stats('amount', {})).toMatchObject({ invalid: 0, sum: '3.625' });
    engine.dispose();
  });

  it('a declared scale is kept, and a larger one is suggested when the first rows have more places', async () => {
    const engine = await open('amount\n12.3456\n1.25\n', { columns: { amount: { type: 'decimal', scale: 2 } } });
    const column = engine.getSnapshot().columns[0]!;
    expect(column).toMatchObject({ type: 'decimal', scale: 2 });
    expect(column.suggestion).toMatchObject({ type: 'decimal', scale: 4 });
    expect(await engine.stats('amount', {})).toMatchObject({ count: 1, invalid: 1 }); // a declared scale is still a rule
    const fits = await open('amount\n12.34\n1.2\n', { columns: { amount: { type: 'decimal', scale: 2 } } });
    expect(fits.getSnapshot().columns[0]!.suggestion).toBeUndefined();
    engine.dispose();
    fits.dispose();
  });

  it('a deep fraction never makes a value that fits at 2 places stop fitting', async () => {
    // An inferred scale stops at 20 places, so 18 whole digits still fit in 38.
    const engine = await open('amount\n123456789.12\n5.50\n0.' + '1'.repeat(31) + '\n');
    await engine.setColumnType('amount', 'decimal');
    expect(engine.getSnapshot().columns[0]).toMatchObject({ type: 'decimal', scale: 20 });
    expect(await engine.stats('amount', {})).toMatchObject({ count: 2, invalid: 1, sum: '123456794.62' + '0'.repeat(18) });
    const opened = await open('amount\n123456789.12\n5.50\n0.' + '1'.repeat(31) + '\n', { columns: { amount: 'decimal' } });
    expect(opened.getSnapshot().columns[0]).toMatchObject({ scale: 20 });
    expect(await opened.stats('amount', {})).toMatchObject({ count: 2, sum: '123456794.62' + '0'.repeat(18) });
    engine.dispose();
    opened.dispose();
  });

  it('a long whole part after the sampled rows still fits when the first row has a deep fraction (HL-139)', async () => {
    const rows = ['0.' + '1'.repeat(31), ...Array.from({ length: 999 }, () => '1.00'), '123456789.12'];
    const csv = 'amount\n' + rows.join('\n') + '\n';
    const opened = await open(csv, { columns: { amount: 'decimal' } });
    expect(await opened.stats('amount', {})).toMatchObject({ count: 1000, invalid: 1 }); // only the 31-place value, as at the old default
    expect((await opened.stats('amount', {})).sum).toBe('123457788.12' + '0'.repeat(18));
    const later = await open(csv);
    await later.setColumnType('amount', 'decimal');
    expect(await later.stats('amount', {})).toMatchObject({ count: 1000, invalid: 1 });
    opened.dispose();
    later.dispose();
  });

  it('a larger scale is suggested only when it makes every sampled value valid (HL-140)', async () => {
    const engine = await open('amount\n123456789.12\n0.' + '1'.repeat(31) + '\n', { columns: { amount: { type: 'decimal', scale: 2 } } });
    expect(engine.getSnapshot().columns[0]!.suggestion).not.toMatchObject({ type: 'decimal' });
    const fine = await open('amount\n123456789.12\n0.123456\n', { columns: { amount: { type: 'decimal', scale: 2 } } });
    expect(fine.getSnapshot().columns[0]!.suggestion).toMatchObject({ type: 'decimal', scale: 6 });
    engine.dispose();
    fine.dispose();
  });

  it('a column of values beyond 30 places is suggested as a number, not as a decimal that cannot hold them', async () => {
    const engine = await open('amount\n0.' + '1'.repeat(31) + '\n0.5\n');
    expect(engine.getSnapshot().columns[0]!.suggestion).toMatchObject({ type: 'number' });
    engine.dispose();
  });

  it('a value too long for any decimal does not lower the scale the others take (issue 8)', async () => {
    // 39 digits is past the limit of 38, and 37 whole digits leave no room for the 2 places a decimal takes at least.
    for (const long of ['9'.repeat(39), '9'.repeat(37)]) {
      const csv = 'amount\n12.3456\n' + long + '\n1.2500\n';
      const opened = await open(csv, { columns: { amount: 'decimal' } });
      const later = await open(csv);
      await later.setColumnType('amount', 'decimal');
      for (const engine of [opened, later]) {
        expect(engine.getSnapshot().columns[0]).toMatchObject({ type: 'decimal', scale: 4 });
        expect(await engine.stats('amount', {})).toMatchObject({ count: 2, invalid: 1, sum: '13.5956' });
        engine.dispose();
      }
    }
  });

  it('a declared scale past 20 that holds every value is not offered floating point instead (issue 9)', async () => {
    const deep = '0.' + '1'.repeat(21);
    const engine = await open('amount\n' + deep + '\n0.5\n', { columns: { amount: { type: 'decimal', scale: 21 } } });
    expect(engine.getSnapshot().columns[0]!.suggestion).toBeUndefined();
    await engine.setColumnType('amount', { type: 'decimal', scale: 25 });
    expect(engine.getSnapshot().columns[0]!.suggestion).toBeUndefined();
    const short = await open('amount\n' + deep + '\n1e5\n', { columns: { amount: { type: 'decimal', scale: 21 } } });
    expect(short.getSnapshot().columns[0]!.suggestion).toMatchObject({ type: 'number' }); // 1e5 is not a decimal
    engine.dispose();
    short.dispose();
  });

  it('column type changes made together finish in the order they were asked for', async () => {
    const engine = await open('a\n1.5\n2.25\n3\n');
    await Promise.all([engine.setColumnType('a', 'decimal'), engine.setColumnType('a', 'text')]);
    expect(engine.getSnapshot().columns[0]).toMatchObject({ type: 'text' });
    await Promise.all([engine.setColumnType('a', 'text'), engine.setColumnType('a', 'decimal')]);
    expect(engine.getSnapshot().columns[0]).toMatchObject({ type: 'decimal', scale: 2 });
    engine.dispose();
  });

  it('a larger scale stays suggested when the rest of the column looks like text, and goes once it is taken', async () => {
    const engine = await open('amount\n12.3456\n1.25\nn/a\n', { columns: { amount: { type: 'decimal', scale: 2 } } });
    expect(engine.getSnapshot().columns[0]!.suggestion).toMatchObject({ type: 'decimal', scale: 4 }); // not "text"
    await engine.setColumnType('amount', { type: 'decimal', scale: 4 });
    expect(engine.getSnapshot().columns[0]!.suggestion).not.toMatchObject({ type: 'decimal' }); // no longer stale
    await engine.setColumnType('amount', { type: 'decimal', scale: 2 });
    expect(engine.getSnapshot().columns[0]!.suggestion).toMatchObject({ type: 'decimal', scale: 4 }); // back again
    engine.dispose();
  });

  it('sums integers beyond 2^53 exactly, and averages with rounding half away from zero', async () => {
    const engine = await open('n\n9007199254740993\n1\n1\n', { columns: { n: 'integer' } });
    expect(await engine.stats('n', {})).toMatchObject({ sum: '9007199254740995', min: '1', max: '9007199254740993' });
    const small = await open('n\n1\n2\n2\n', { columns: { n: 'integer' } });
    expect((await small.stats('n', {}, { meanScale: 2 })).mean).toBe('1.67');
    const half = await open('n\n-1\n-2\n', { columns: { n: 'integer' } });
    expect((await half.stats('n', {}, { meanScale: 0 })).mean).toBe('-2'); // -1.5 rounds away from zero
  });

  it('summarizes within a filter, counts distinct values, and sums floats with compensation', async () => {
    const engine = await open('g,v\na,0.1\nb,0.2\na,0.3\nb,\n', { columns: { v: 'number' } });
    expect(await engine.stats('v', { filters: [{ column: 'g', op: 'equals', value: 'a' }] })).toMatchObject({ count: 2, sum: '0.4' });
    expect(await engine.stats('g', {}, { unique: true })).toMatchObject({ count: 4, unique: 2, sum: null, mean: null });
    const many = await open('v\n' + Array.from({ length: 10 }, () => '0.1').join('\n') + '\n', { columns: { v: 'number' } });
    expect((await many.stats('v', {})).sum).toBe('1');
  });

  it('counts true booleans and keeps dates as written', async () => {
    const engine = await open('f,d\ntrue,2026-12-31\nfalse,2026-01-05\nyes,2026-02-30\n', { columns: { f: 'boolean', d: 'date' } });
    expect(await engine.stats('f', {})).toMatchObject({ count: 3, trueCount: 2 });
    expect(await engine.stats('d', {})).toMatchObject({ count: 2, invalid: 1, min: '2026-01-05', max: '2026-12-31' });
  });

  it('groups and totals exactly', async () => {
    const engine = await open('team,pay,n\nred,10.10,1\nblue,20.20,2\nred,0.05,3\nblue,,4\n', { columns: { pay: { type: 'decimal', scale: 2 }, n: 'integer' } });
    const result = await engine.aggregate({ groupBy: 'team', measures: [{ column: 'pay', fn: 'sum' }, { column: 'pay', fn: 'mean' }, { column: 'n', fn: 'max' }, { column: 'team', fn: 'count' }] }, {});
    expect(result.truncated).toBe(false);
    expect(result.groups).toEqual([
      { key: 'red', count: 2, values: ['10.15', '5.075000', '3', '2'] },
      { key: 'blue', count: 2, values: ['20.20', '20.200000', '4', '2'] },
    ]);
    expect((await engine.aggregate({ groupBy: 'team', limit: 1 }, {})).truncated).toBe(true);
    await expect(engine.aggregate({ groupBy: 'nope' }, {})).rejects.toMatchObject({ code: 'invalid-query' });
  });
});

describe('edits', () => {
  it('edits cells without touching the file, with undo and redo, and keeps sorts and filters current', async () => {
    const text = 'name,score\nAnn,10\nBo,30\nCy,20\n';
    const source = file(text);
    const engine = new Engine({ columns: { score: 'integer' } });
    await engine.open([source]);
    const sorted = { sort: [{ column: 'score', direction: 'desc' as const }] };
    expect((await cells(engine, sorted)).map((r) => r[0])).toEqual(['Bo', 'Cy', 'Ann']);
    const revision = engine.getSnapshot().revision;

    await engine.edit.apply([{ row: 0, column: 'score', value: '99', expected: '10' }]);
    expect(engine.getSnapshot().revision).toBeGreaterThan(revision);
    expect(engine.getSnapshot().edits).toEqual({ count: 1, canUndo: true, canRedo: false });
    const after = await all(engine, sorted);
    expect(after.rows.map((r) => r.cells[0])).toEqual(['Ann', 'Bo', 'Cy']);
    expect(after.rows[0]).toMatchObject({ edited: [1], cells: ['Ann', '99'] });
    expect((await all(engine, { filters: [{ column: 'score', op: 'gt', value: '50' }] })).rows.map((r) => r.cells[0])).toEqual(['Ann']);
    expect((await engine.stats('score', {})).sum).toBe('149');
    expect(await source.text()).toBe(text); // the file is not changed

    await engine.edit.undo();
    expect((await cells(engine, sorted)).map((r) => r[0])).toEqual(['Bo', 'Cy', 'Ann']);
    expect((await all(engine)).rows[0]!.edited).toBeUndefined();
    expect(engine.getSnapshot().edits).toEqual({ count: 0, canUndo: false, canRedo: true });
    await engine.edit.redo();
    expect((await cells(engine))[0]).toEqual(['Ann', '99']);
    engine.dispose();
  });

  it('turns a number column invalid when an edit is not valid, and valid again on undo', async () => {
    const engine = await open('n\n1\n2\n3\n', { columns: { n: 'integer' } });
    await engine.stats('n', {}); // builds the column
    await engine.edit.apply([{ row: 1, column: 'n', value: 'oops' }]);
    expect(await engine.stats('n', {})).toMatchObject({ count: 2, invalid: 1, sum: '4' });
    await engine.edit.undo();
    expect(await engine.stats('n', {})).toMatchObject({ count: 3, invalid: 0, sum: '6' });
    await engine.edit.apply([{ row: 0, column: 'n', value: '99999999999999999999' }]);
    expect((await engine.stats('n', {})).sum).toBe('100000000000000000004');
    await engine.edit.apply([{ row: 0, column: 'n', value: '' }]);
    expect(await engine.stats('n', {})).toMatchObject({ count: 2, missing: 1 });
  });

  it('edits found by search, and updates search results', async () => {
    const engine = await open('a,b\nfoo,1\nbar,2\n');
    expect((await all(engine, { search: 'zzz' })).total).toBe(0);
    await engine.edit.apply([{ row: 1, column: 'a', value: 'zzz-here' }]);
    expect((await all(engine, { search: 'ZZZ' })).rows.map((r) => r.row)).toEqual([1]);
    await engine.edit.undo();
    expect((await all(engine, { search: 'zzz' })).total).toBe(0);
  });

  it('refuses edits that are stale, out of range, the wrong shape, or too large, and changes nothing', async () => {
    const engine = await open('a\n1\n2\n');
    const fails = (patches: object[], code: string, options = {}) => expect(engine.edit.apply(patches as never, options)).rejects.toMatchObject({ code });
    await fails([{ row: 0, column: 'a', value: 'x', expected: 'not what it says' }], 'stale');
    await fails([{ row: 5, column: 'a', value: 'x' }], 'invalid-edit');
    await fails([{ row: -1, column: 'a', value: 'x' }], 'invalid-edit');
    await fails([{ row: 0, column: 'a', value: 5 }], 'invalid-edit');
    await fails([{ row: 0, column: 'a', value: 'x'.repeat(1024 * 1024 + 1) }], 'invalid-edit');
    await fails([{ row: 0, column: 'nope', value: 'x' }], 'invalid-query');
    await fails([{ row: 0, column: 'a', value: 'x' }], 'stale', { revision: engine.getSnapshot().revision - 1 });
    expect(engine.getSnapshot().edits.count).toBe(0);
    expect(await cells(engine)).toEqual([['1'], ['2']]);
    await expect(engine.edit.apply([{ row: 0, column: 'a', value: 'x' }], { revision: engine.getSnapshot().revision })).resolves.toMatchObject({ applied: 1 });
  });

  it('holds 10,000 edits within the budget, and undoes them all', async () => {
    const text = 'a,b\n' + Array.from({ length: 12_000 }, (_, i) => `${i},v${i}`).join('\n') + '\n';
    const engine = await open(text);
    const patches = Array.from({ length: 10_000 }, (_, i) => ({ row: i, column: 'b', value: `edited ${i}` }));
    for (let i = 0; i < patches.length; i += 500) await engine.edit.apply(patches.slice(i, i + 500));
    const snap = engine.getSnapshot();
    expect(snap.edits.count).toBe(10_000);
    expect(snap.memory.used).toBeLessThan(snap.memory.limit);
    expect((await engine.getRows({}, { offset: 9_999, limit: 2 })).rows.map((r) => r.cells[1])).toEqual(['edited 9999', 'v10000']);
    for (let i = 0; i < 20; i++) await engine.edit.undo();
    expect(engine.getSnapshot().edits.count).toBe(0);
  });

  it('refuses an edit batch that does not fit a small memory budget, and says so', async () => {
    const engine = await open('a\n' + Array.from({ length: 50 }, (_, i) => String(i)).join('\n') + '\n', { memoryBudget: 400_000 });
    const big = Array.from({ length: 50 }, (_, i) => ({ row: i, column: 'a', value: 'y'.repeat(5000) }));
    await expect(engine.edit.apply(big)).rejects.toMatchObject({ code: 'memory' });
    expect(engine.getSnapshot().edits.count).toBe(0);
  });
});

describe('export', () => {
  const read = async (stream: ReadableStream<Uint8Array>) => {
    const parts: string[] = [];
    const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
    const reader = stream.getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      parts.push(decoder.decode(value, { stream: true }));
    }
    return parts.join('');
  };

  it('writes what was sorted and filtered, in spreadsheet-safe form by default', async () => {
    const engine = await open('name,note\nAnn,=1+1\nBo,"say ""hi"""\nCy,-5\n@evil,x\n');
    const csv = await read(engine.export({ sort: [{ column: 'name', direction: 'desc' }] }));
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const parsed = Papa.parse(csv.slice(1), { skipEmptyLines: true }).data;
    // descending by locale: punctuation sorts first, so "@evil" comes last; defused cells begin with a quote mark
    expect(parsed).toEqual([['name', 'note'], ['Cy', '-5'], ['Bo', 'say "hi"'], ['Ann', "'=1+1"], ["'@evil", 'x']]);
  });

  it('writes raw values exactly, with no mark and no defusing, when asked', async () => {
    const engine = await open('name,note\nAnn,=1+1\nBo,"a,b"\n');
    expect(await read(engine.export({}, { mode: 'raw' }))).toBe('name,note\r\nAnn,=1+1\r\nBo,"a,b"\r\n');
    expect(await read(engine.export({}, { mode: 'raw', columns: ['note'], delimiter: ';' }))).toBe('note\r\n=1+1\r\na,b\r\n'); // a comma needs no quotes when the delimiter is a semicolon
  });

  it('writes JSON that keeps every digit, and edits', async () => {
    const engine = await open('id,amount,ok,t\n007,12345678901234567890.123456789,true,hi\n8,,false,"q""x"\n', { columns: { id: 'integer', amount: { type: 'decimal', scale: 9 }, ok: 'boolean' } });
    await engine.edit.apply([{ row: 1, column: 't', value: 'edited' }]);
    const text = await read(engine.export({}, { format: 'json' }));
    expect(text).toBe('[\n{"id":"007","amount":12345678901234567890.123456789,"ok":true,"t":"hi"},\n{"id":8,"amount":null,"ok":false,"t":"edited"}\n]\n');
    expect(JSON.parse(text)).toHaveLength(2);
    expect(await read((await open('a\n')).export({}, { format: 'json' }))).toBe('[]\n');
  });

  it('streams large results in pieces, and every record is there exactly once', async () => {
    const n = 7_500;
    const engine = await open('n,s\n' + Array.from({ length: n }, (_, i) => `${i},"x,${i}"`).join('\n') + '\n', { columns: { n: 'integer' } });
    const stream = engine.export({ sort: [{ column: 'n', direction: 'desc' }] }, { mode: 'raw' });
    const reader = stream.getReader();
    let pieces = 0;
    let text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      pieces++;
      text += new TextDecoder().decode(value);
    }
    expect(pieces).toBeGreaterThan(2);
    const rows = Papa.parse(text, { skipEmptyLines: true }).data;
    expect(rows).toHaveLength(n + 1);
    expect(rows[1]).toEqual([String(n - 1), `x,${n - 1}`]);
    expect(new Set(rows.slice(1).map((r) => r[0])).size).toBe(n);
  });

  it('fails if the data changes during an export, and stops when cancelled', async () => {
    // many pages, so the export cannot finish before the edit lands, however slow the machine
    const engine = await open('n\n' + Array.from({ length: 60000 }, (_, i) => String(i)).join('\n') + '\n');
    const stream = engine.export({}, { mode: 'raw' });
    const reader = stream.getReader();
    await reader.read();
    await engine.edit.apply([{ row: 0, column: 'n', value: 'changed' }]);
    // a page already being made may still arrive; the one after it must not
    const outcome = await (async () => {
      for (let i = 0; i < 40; i++) {
        const next = await reader.read().then((r) => (r.done ? 'done' : null), (error: { code?: string }) => error.code ?? 'error');
        if (next) return next;
      }
      return 'ran on';
    })();
    expect(outcome).toBe('stale');

    const controller = new AbortController();
    const cancelled = engine.export({}, { mode: 'raw', signal: controller.signal });
    const r2 = cancelled.getReader();
    await r2.read();
    controller.abort();
    await expect(r2.read()).rejects.toMatchObject({ code: 'aborted' });
  });
});

describe('which groups a limit keeps', () => {
  // the smallest groups come first in the file, and two tie for second place
  const data = 'team,n,paid\nzed,1,0.10\nyan,2,5.00\nbo,3,9.00\nal,4,9.00\nmax,5,100.00\nmax,6,-1.00\n';
  const keys = async (spec: Partial<AggregateSpec>) => {
    const engine = await open(data, { columns: { n: { type: 'integer' }, paid: { type: 'decimal', scale: 2 } } });
    const { groups, truncated } = await engine.aggregate({ groupBy: 'team', measures: [{ column: 'paid', fn: 'sum' }], limit: 3, ...spec }, {});
    return { keys: groups.map((g) => g.key), truncated };
  };

  it('keeps the largest, ties by name, when ordered by value', async () => {
    expect(await keys({ order: 'value' })).toEqual({ keys: ['max', 'al', 'bo'], truncated: true });
  });
  it('orders by a mean, a count, a minimum and a maximum too', async () => {
    expect((await keys({ order: 'value', measures: [{ column: 'paid', fn: 'mean' }] })).keys).toEqual(['max', 'al', 'bo']);
    expect((await keys({ order: 'value', measures: [{ column: 'team', fn: 'count' }] })).keys).toEqual(['max', 'al', 'bo']);
    expect((await keys({ order: 'value', measures: [{ column: 'n', fn: 'min' }] })).keys).toEqual(['max', 'al', 'bo']);
    expect((await keys({ order: 'value', measures: [{ column: 'n', fn: 'max' }] })).keys).toEqual(['max', 'al', 'bo']);
  });
  it('orders by the number of rows when nothing is measured', async () => {
    expect((await keys({ order: 'value', measures: [] })).keys).toEqual(['max', 'al', 'bo']);
  });
  it('keeps the first by name when ordered by key, and the first in the file when not ordered', async () => {
    expect((await keys({ order: 'key' })).keys).toEqual(['al', 'bo', 'max']);
    expect((await keys({})).keys).toEqual(['zed', 'yan', 'bo']);
  });
});

describe('search keeps the named columns', () => {
  const data = 'name,note,amount\nAna,paid rent,10\nBen,ana called,20\nCara,rent,30\n';
  const reads = (engine: Engine) => vi.spyOn(engine as unknown as { scanColumns: () => Promise<void> }, 'scanColumns');
  const names = async (engine: Engine, query: Query) => (await cells(engine, query)).map((r) => r[0]);
  const named = ['name', 'note'];

  it('reads the file once, and not again for the next search', async () => {
    const engine = await open(data);
    const scans = reads(engine);
    expect(await names(engine, { search: 'RENT', searchColumns: named })).toEqual(['Ana', 'Cara']);
    expect(await names(engine, { search: 'ana', searchColumns: named })).toEqual(['Ana', 'Ben']);
    expect(await names(engine, { search: 'call', searchColumns: named, filters: [{ column: 'name', op: 'equals', value: 'Ben' }] })).toEqual(['Ben']);
    expect(scans).toHaveBeenCalledTimes(1);
  });

  it('reads them ahead once a page is out, so the first search does not wait for the file', async () => {
    const engine = await open(data);
    const scans = reads(engine);
    await cells(engine, { searchColumns: named });
    await vi.waitFor(() => expect(scans).toHaveBeenCalled());
    await new Promise((done) => setTimeout(done, 20));
    scans.mockClear();
    expect(await names(engine, { search: 'rent', searchColumns: named })).toEqual(['Ana', 'Cara']);
    expect(scans).not.toHaveBeenCalled();
  });

  it('looks only among the last matches while the text grows, and starts over when anything else changes', async () => {
    const engine = await open(data);
    const searched = vi.spyOn(engine as unknown as { searchRows: (candidates: Uint32Array | null) => Promise<Uint32Array> }, 'searchRows');
    const among = () => searched.mock.calls.at(-1)![0]?.length ?? 'every row';
    expect(await names(engine, { search: 're', searchColumns: named })).toEqual(['Ana', 'Cara']);
    expect(await names(engine, { search: 'RENT', searchColumns: named })).toEqual(['Ana', 'Cara']);
    expect(among()).toBe(2);
    expect(await names(engine, { search: 'ana', searchColumns: named })).toEqual(['Ana', 'Ben']);
    expect(among()).toBe('every row');
    expect(await names(engine, { search: 'ana c', searchColumns: ['note'] })).toEqual(['Ben']);
    expect(among()).toBe('every row');
    await engine.edit.apply([{ row: 2, column: 'note', value: 'ana came' }]);
    expect(await names(engine, { search: 'ana ca', searchColumns: ['note'] })).toEqual(['Ben', 'Cara']);
    expect(among()).toBe('every row');
  });

  it('matches what was edited since', async () => {
    const engine = await open(data);
    expect(await names(engine, { search: 'zoo', searchColumns: named })).toEqual([]);
    await engine.edit.apply([{ row: 1, column: 'note', value: 'at the zoo' }]);
    expect(await names(engine, { search: 'zoo', searchColumns: named })).toEqual(['Ben']);
  });

  it('keeps nothing and reads the file as before when there is no room', async () => {
    const engine = await open(data);
    const budget = (engine as unknown as { budget: MemoryBudget }).budget;
    vi.spyOn(budget, 'fits').mockReturnValue(false);
    const scans = reads(engine);
    expect(await names(engine, { search: 'rent', searchColumns: named })).toEqual(['Ana', 'Cara']);
    expect(await names(engine, { search: 'ana', searchColumns: named })).toEqual(['Ana', 'Ben']);
    expect(scans).toHaveBeenCalledTimes(2);
  });

  it('looks in the text of a column that is not text', async () => {
    const engine = await open(data, { columns: { amount: { type: 'number' } } });
    const kept = (engine as unknown as { cache: { get: (column: number) => unknown } }).cache;
    expect(await names(engine, { search: '2', searchColumns: ['name', 'amount'] })).toEqual(['Ben']);
    expect(kept.get(0)).toBeUndefined(); // nothing is kept that the search could not use alone
    expect(await names(engine, { search: '3', searchColumns: ['name', 'amount'] })).toEqual(['Cara']);
  });
});

describe('folded search text', () => {
  const columns = { amount: { type: 'decimal', scale: 2 }, flag: { type: 'boolean' }, day: { type: 'date' } } as const;
  const header = ['name', 'amount', 'flag', 'day'];
  const rows = [
    ['ΟΣ', '0001.00', 'TRUE', '2026-01-01'],
    ['İstanbul', '9007199254740993.07', 'no', 'bad date'],
    ['Zoë', 'bad', '', ''],
    ['Space bar', '0.00', 'yes', '2026-03-04'],
  ];
  const csv = [header, ...rows].map((row) => row.join(',')).join('\n');
  const ids = async (engine: Engine, search: string, searchColumns?: string[]) =>
    (await all(engine, { search, searchColumns })).rows.map((r) => r.row);
  const scans = (engine: Engine) => vi.spyOn(engine as unknown as { scanColumns: () => Promise<void> }, 'scanColumns');

  it('matches a per-cell filter for default, mixed and changing scopes without scanning again', async () => {
    const engine = await open(csv, { columns });
    const read = scans(engine);
    for (const scope of [undefined, ['amount', 'flag'], ['name', 'day']]) {
      read.mockClear();
      for (const search of ['00', '0001.', '0', '0001', '93.07', 'ΟΣ', 'i\u0307', 'oë', ' true ', 'bad', '2026-', 'bar0', 'none', 'none!']) {
        const want = rows.flatMap((row, i) => row.some((cell, j) =>
          (!scope || scope.includes(header[j]!)) && cell.toLowerCase().includes(search.trim().toLowerCase())) ? [i] : []);
        expect(await ids(engine, search, scope), search).toEqual(want);
      }
      expect(read).toHaveBeenCalledTimes(1);
    }
    expect(await ids(engine, 'bad\0')).toEqual([]);
    expect(await ids(engine, 'bar\u00000.00')).toEqual([]);
  });

  it('finds real embedded separators without joining adjacent cells', async () => {
    const engine = await open('{"a":"left\\u0000right","b":"end"}\n', {}, 'test.ndjson');
    expect(await ids(engine, 'left')).toEqual([0]);
    expect(await ids(engine, 'left\0right')).toEqual([0]);
    expect(await ids(engine, 'right\0end')).toEqual([]);
  });

  it('shares a cold scan, survives a cancelled reader and invalidates after edits and replacement', async () => {
    const engine = await open(csv, { columns });
    const read = scans(engine);
    const controller = new AbortController();
    const first = engine.getRows({ search: 'space' }, { offset: 0, limit: 1 }, { signal: controller.signal });
    const other = ids(engine, 'bad');
    controller.abort();
    await expect(first).rejects.toMatchObject({ code: 'aborted' });
    expect(await other).toEqual([1, 2]);
    expect(read).toHaveBeenCalledTimes(1);
    await engine.edit.apply([{ row: 0, column: 'name', value: 'new' }, { row: 2, column: 'name', value: 'NEW' }]);
    expect(await ids(engine, 'new')).toEqual([0, 2]);
    await engine.edit.undo();
    expect(await ids(engine, 'new')).toEqual([]);
    await engine.edit.redo();
    expect(await ids(engine, 'new')).toEqual([0, 2]);
    await engine.open([file(csv)]);
    expect(await ids(engine, 'new')).toEqual([]);
  });

  it('discards an interrupted build and never installs a partial or stale index', async () => {
    const engine = await open(csv, { columns });
    const read = scans(engine);
    const original = Object.getPrototypeOf(engine).scanColumns;
    read.mockImplementationOnce(async (...args) => {
      await original.apply(engine, args);
      await engine.edit.apply([{ row: 1, column: 'name', value: 'changed' }]);
    });
    await expect(ids(engine, 'space')).rejects.toMatchObject({ code: 'aborted' });
    expect(await ids(engine, 'changed')).toEqual([1]);
    expect(await ids(engine, 'i\u0307stanbul')).toEqual([]);
  });

  it('keeps a complete index after filtering and releases cancelled work on disposal', async () => {
    const engine = await open(csv, { columns });
    const query = { search: 'bad', filters: [{ column: 'name', op: 'equals', value: 'Zoë' }] };
    expect((await all(engine, query)).rows.map((r) => r.row)).toEqual([2]);
    expect(await ids(engine, 'bad')).toEqual([1, 2]);
    const next = await open(csv, { columns });
    const pending = ids(next, 'bad');
    next.dispose();
    await expect(pending).rejects.toMatchObject({ code: 'aborted' });
    await vi.waitFor(() => expect((next as unknown as { budget: MemoryBudget }).budget.accounted).toBe(0));
  });

  it('evicts on pressure and releases a failed build even when the last row is huge', async () => {
    const engine = await open(csv, { columns });
    const { budget } = engine as unknown as { budget: MemoryBudget };
    const base = budget.accounted;
    await ids(engine, 'space');
    budget.reserve(budget.limit - base, 'pressure');
    budget.release(budget.limit - base);
    expect(await ids(engine, 'bad')).toEqual([1, 2]);
    const wide = await open('a,b\nshort,1\n' + 'x'.repeat(100_000) + ',2\n', { sampleRows: 1 });
    const memory = (wide as unknown as { budget: MemoryBudget }).budget;
    memory.reserve(memory.limit - memory.accounted - 1024, 'other work');
    const before = memory.accounted;
    expect(await ids(wide, 'xxx')).toEqual([1]);
    expect(memory.accounted - before).toBe(4);
  });
});

describe('a filtered view of rows already sorted', () => {
  // many ties, missing and invalid values, -0 beside 0, and texts the collator holds equal
  const random = rng(11);
  const row = () => [pick(random, ['b', 'a', 'A', '\u00e1', '', 'c']), pick(random, ['1', '2', '-0', '0', '10', '', 'x']), pick(random, ['in', 'out'])].join(',');
  const text = 't,n,k\n' + Array.from({ length: 300 }, row).join('\n') + '\n';
  const options = { columns: { n: { type: 'number' } } } as const;
  const rows = async (engine: Engine, query: Query) => (await all(engine, query)).rows.map((r) => r.row);

  it('has the order that sorting those rows alone gives, and sorts nothing', async () => {
    const sorts: NonNullable<Query['sort']>[] = [[{ column: 't' }], [{ column: 't', direction: 'desc' }], [{ column: 'n' }], [{ column: 'n', direction: 'desc' }], [{ column: 't' }, { column: 'n', direction: 'desc' }]];
    const picks: Query[] = [{ filters: [{ column: 'k', op: 'equals', value: 'in' }] }, { search: 'a' }];
    for (const sort of sorts) {
      const engine = await open(text, options);
      await rows(engine, { sort });
      const sorted = vi.spyOn(engine as unknown as { sortRows: () => Promise<Uint32Array> }, 'sortRows');
      for (const query of picks) {
        const reused = await rows(engine, { ...query, sort });
        expect(reused.length).toBeGreaterThan(0);
        expect(sorted).not.toHaveBeenCalled();
        expect(reused).toEqual(await rows(await open(text, options), { ...query, sort }));
      }
    }
  });
});

describe('memory the engine gets back', () => {
  const inside = (engine: Engine) =>
    engine as unknown as { budget: MemoryBudget; cache: { get: (column: number) => unknown }; keepText: (...args: unknown[]) => Promise<void> };

  it('gives up a search column that would have to push something out', async () => {
    // the sample sees short text, so column `a` takes far more once built than was judged, and more than there is
    const text = 'a,b\n' + 'x,1\n'.repeat(1000) + `${'y'.repeat(2000)},1\n`.repeat(200);
    const engine = await open(text, { memoryBudget: 600_000 });
    await engine.stats('b', {});
    const kept = vi.spyOn(inside(engine), 'keepText');
    await engine.getRows({ searchColumns: ['a'] }, { offset: 0, limit: 1 });
    await kept.mock.results[0]!.value;
    expect(inside(engine).cache.get(0)).toBeUndefined();
    expect(inside(engine).cache.get(1)).toBeDefined();
  });

  it('can still drop a column to make room after other files are opened', async () => {
    const data = 'name,amount\nAna,10\nBen,30\n';
    const engine = await open(data, { columns: { amount: { type: 'number' } } });
    await engine.open([file(data)]);
    await engine.stats('amount', {});
    const { budget } = inside(engine);
    expect(() => budget.reserve(budget.limit - budget.accounted + 1, 'more than is free')).not.toThrow();
  });
});

describe('search in named columns', () => {
  const data = 'name,note,account\nAna,paid rent,40011234567\nBen,ana called,40019999999\nCara,rent,50000000001\n';
  it('looks only where the query says, and everywhere when it says nothing', async () => {
    const engine = await open(data);
    expect((await cells(engine, { search: '4001' })).length).toBe(2);
    expect((await cells(engine, { search: '4001', searchColumns: ['name', 'note'] })).length).toBe(0);
    expect((await cells(engine, { search: 'ana', searchColumns: ['name'] })).map((r) => r[0])).toEqual(['Ana']);
    // another choice of columns is another answer, not the one remembered
    expect((await cells(engine, { search: 'ana', searchColumns: ['note'] })).map((r) => r[0])).toEqual(['Ben']);
    expect((await cells(engine, { search: 'ana' })).length).toBe(2);
  });
  it('looks in the file name column of joined files when it is named, and only then', async () => {
    const engine = new Engine({ append: true });
    await engine.open([file('n\n1\n', 'alpha.csv'), file('n\n2\n', 'beta.csv')]);
    expect((await cells(engine, { search: 'beta' })).length).toBe(0);
    expect(await cells(engine, { search: 'beta', searchColumns: ['File'] })).toEqual([['beta.csv', '2']]);
  });
  it('says so when a named column is not there', async () => {
    const engine = await open(data);
    await expect(cells(engine, { search: 'a', searchColumns: ['nope'] })).rejects.toThrow(/nope/);
  });
});

describe('where a rejected record is in the file', () => {
  it('counts every one past the number kept in full', async () => {
    const engine = await open('a,b\nx\ny\nz\nfine,1\nfine,1\nfine,1\nfine,1\nfine,1\nfine,1\nw\n"open,2\n', { limits: { maxStoredIssues: 2 } });
    const { issues, files } = engine.getSnapshot();
    expect(issues.items.map((i) => i.line)).toEqual([2, 3]);
    expect(issues.counts).toMatchObject({ ragged: 4, 'unclosed-quote': 1 });
    expect(issues.capped).toBe(true);
    expect(files[0]!.rejected).toBe(5);
  });
  it('gives the line as an editor counts it, past blank lines, quoted line breaks and a byte order mark', async () => {
    // lines: 1 header, 2-3 one record with a break in quotes, 4 blank, 5 ragged, 6 good, 7 blank, 8 ragged, 9 an open quote
    const text = '\uFEFFa,b\r\n"one\r\ntwo",1\r\n\r\nshort\r\nfine,2\r\n\r\nlong,3,4\r\n"never closed,5\r\n';
    const engine = await open(text);
    expect(engine.getSnapshot().issues.items.filter((i) => i.record !== undefined).map((i) => [i.kind, i.record, i.line])).toEqual([
      ['ragged', 2, 5],
      ['ragged', 4, 8],
      ['unclosed-quote', 5, 9],
    ]);
  });
});

describe('opening a second file in the same engine', () => {
  it('forgets the first: rows, earlier searches and memory', async () => {
    const engine = await open('name,id\nalice,1\nbob,2\n');
    const found = (search: string) => cells(engine, { search, searchColumns: ['name'] });
    expect(await found('alice')).toEqual([['alice', '1']]);
    await engine.open([file('name,id\ncarol,3\ndave,4\n')]);
    expect(await found('alice')).toEqual([]);
    expect(await found('bob')).toEqual([]);
    expect(await found('carol')).toEqual([['carol', '3']]);
    expect(engine.getSnapshot()).toMatchObject({ status: 'ready', rowCount: 2, incomplete: false });
    const used = engine.getSnapshot().memory.used;
    for (let i = 0; i < 3; i++) await engine.open([file('name,id\ncarol,3\ndave,4\n')]);
    expect(engine.getSnapshot().memory.used).toBeLessThanOrEqual(used);
    engine.dispose();
  });
  it('refuses as stale what was still reading the first', async () => {
    const engine = await open('n\n' + '1\n'.repeat(5000));
    const out = engine.export({}).getReader();
    await out.read();
    const page = expect(engine.getRows({}, { offset: 4000, limit: 10 })).rejects.toMatchObject({ code: 'stale' });
    const edit = expect(engine.edit.apply([{ row: 4000, column: 'n', value: '2' }])).rejects.toMatchObject({ code: 'stale' });
    const sum = expect(engine.stats('n', {})).rejects.toBeInstanceOf(Error);
    for (let i = 0; i < 2; i++) await Promise.resolve(); // the edit is now reading the row
    await engine.open([file('n\n1\n')]);
    await Promise.all([page, edit, sum]);
    await expect(out.read()).rejects.toMatchObject({ code: 'stale' });
    engine.dispose();
  });
  it('refuses a binary file named .csv, and orders text keys by their numbers', async () => {
    await expect(new Engine().open([file('a,b\n\u0000\u0001,2\n')])).rejects.toMatchObject({ code: 'not-csv' });
    const stray = await open('a,b\n' + '1,2\n'.repeat(500) + '\u0000,3\n'); // one stray zero in a real table
    expect(stray.getSnapshot().rowCount).toBe(501);
    stray.dispose();
    const engine = await open('week\nWeek 10\nWeek 2\nWeek 1\n');
    expect((await engine.aggregate({ groupBy: 'week', order: 'key' }, {})).groups.map((g) => g.key)).toEqual(['Week 1', 'Week 2', 'Week 10']);
    engine.dispose();
  });
  it('sorts one text column by counting its ranks: ties in file order, blanks last, either way, also when searched', async () => {
    const words = ['Week 10', '', 'Week 2', 'week 2', 'Week 2', 'x', '', 'Week 1', 'é', 'e', 'Z', 'a'];
    const engine = await open('id,w\n' + Array.from({ length: 300 }, (_, i) => `${i + 1},${words[(i * 7 + (i >> 4)) % words.length]}`).join('\n') + '\n', { columns: { id: 'integer' } });
    const ids = async (query: Query) => (await engine.getRows(query, { offset: 0, limit: 300 })).rows.map((r) => r.cells[0]).join(' ');
    // a second column that follows the file makes the same order by comparing, to check the counting against
    for (const collation of ['locale', 'natural'] as const) {
      for (const direction of ['asc', 'desc'] as const) {
        for (const search of ['', 'week']) {
          const w = { column: 'w', collation, direction };
          expect(await ids({ search, sort: [w] })).toBe(await ids({ search, sort: [w, { column: 'id' }] }));
        }
      }
    }
    expect((await cells(engine, { sort: [{ column: 'w', direction: 'desc' }] })).at(-1)![1]).toBe('');
    engine.dispose();
  });
  it('checks JSON records with the built-in parser only where no limit can be crossed', async () => {
    const options = { limits: { maxJsonDepth: 3, maxNumberDigits: 40 } };
    const good = ['{"a":{"b":[1]}}', '{"a":"[[[[[[[["}', '{"a":1,"a":2,"__proto__":3}', `{"a":"${'x'.repeat(100)}","b":123456789012345678901234567890}`, '[1]', '1', '{"a":1,}', '{"a":01}'];
    const engine = await open(good.join('\n') + '\n', options, 'r.ndjson');
    expect(engine.getSnapshot()).toMatchObject({ rowCount: 4, issues: { counts: { 'not-object': 2, 'invalid-record': 2 } } });
    expect(engine.getSnapshot().columns.map((c) => c.key)).toEqual(['a', '__proto__', 'b']);
    expect(engine.getSnapshot().issues.items.find((i) => i.kind === 'invalid-record')!.message).toBe('not valid JSON: key expected at 7');
    engine.dispose();
    for (const [record, code] of [['{"a":{"b":{"c":{}}}}', 'limit-depth'], [`{"a":${'9'.repeat(41)}}`, 'limit-number']]) {
      await expect(open(record + '\n', options, 'r.ndjson')).rejects.toMatchObject({ code });
    }
  });
  it('refuses while one is still opening', async () => {
    const engine = new Engine();
    const first = engine.open([file('a\n1\n')]);
    await expect(engine.open([file('a\n2\n')])).rejects.toMatchObject({ code: 'invalid-query' });
    await first;
    expect(await cells(engine)).toEqual([['1']]);
    engine.dispose();
  });
});

describe('the largest group when a total is past the largest number', () => {
  it('compares means on the scale they are written from', async () => {
    const engine = await open('k,v\nA,1e308\nA,1e308\nZ,1.5e308\n', { columns: { v: { type: 'number' } } });
    const { groups } = await engine.aggregate({ groupBy: 'k', order: 'value', limit: 1, measures: [{ column: 'v', fn: 'mean' }] }, {});
    expect(groups).toEqual([{ key: 'Z', count: 1, values: ['1.5e+308'] }]);
    engine.dispose();
  });
});
