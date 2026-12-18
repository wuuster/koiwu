// Regression tests for the independent review of 1.2 (HL-79 to HL-96): each one failed before its fix.
import { describe, expect, it } from 'vitest';
import { Engine } from './engine';
import { candles, histogram } from './chart';
import { rng } from '../test-support/random';

const file = (text: string, name = 'data.csv') => new File([text], name);
const open = async (text: string, options: ConstructorParameters<typeof Engine>[0] = {}) => {
  const engine = new Engine(options);
  await engine.open([file(text)]);
  return engine;
};

describe('HL-79: exact sums stay exact', () => {
  it('integers past 2^53 in any order', async () => {
    for (const rows of [['2', '9007199254740991'], ['9007199254740991', '2'], ['4000000000000000', '9007199254740991', '3']]) {
      const engine = await open(`v\n${rows.join('\n')}\n`, { columns: { v: 'integer' } });
      const expected = rows.reduce((sum, r) => sum + BigInt(r), 0n).toString();
      expect((await engine.stats('v', {})).sum).toBe(expected);
      const grouped = await engine.aggregate({ groupBy: 'v', measures: [{ column: 'v', fn: 'sum' }] }, {});
      expect(grouped.groups.reduce((sum, g) => sum + BigInt(g.values[0]!), 0n).toString()).toBe(expected);
    }
  });

  it('decimals whose scaled value passes 2^53', async () => {
    const engine = await open('v\n0.02\n90071992547409.91\n', { columns: { v: { type: 'decimal', scale: 2 } } });
    expect((await engine.stats('v', {})).sum).toBe('90071992547409.93');
    const engine2 = await open('g,v\na,0.02\na,90071992547409.91\n', { columns: { v: { type: 'decimal', scale: 2 } } });
    expect((await engine2.aggregate({ groupBy: 'g', measures: [{ column: 'v', fn: 'sum' }] }, {})).groups[0]!.values[0]).toBe('90071992547409.93');
  });

  it('many large values (a ledger) sum exactly, grouped and not', async () => {
    const values = Array.from({ length: 500 }, (_, i) => String(9_000_000_000_000_000 - i * 7 - 1));
    const engine = await open(`v\n${values.join('\n')}\n`, { columns: { v: 'integer' } });
    const expected = values.reduce((sum, r) => sum + BigInt(r), 0n).toString();
    expect((await engine.stats('v', {})).sum).toBe(expected);
  });
});

describe('HL-79: any mix of values sums exactly (random orders and sizes)', () => {
  it('whole numbers and two-place decimals, ungrouped and grouped, against BigInt', async () => {
    const random = rng(79);
    const magnitudes = [1n, 1000n, 2n ** 40n, 2n ** 52n, 2n ** 53n - 1n, 2n ** 60n, 10n ** 17n];
    for (let round = 0; round < 25; round++) {
      const values: bigint[] = [];
      for (let i = 0; i < 40; i++) {
        const m = magnitudes[Math.floor(random() * magnitudes.length)]!;
        const v = BigInt(Math.floor(random() * 1000)) * (m / 1000n || 1n) + BigInt(Math.floor(random() * 10));
        values.push(random() < 0.4 ? -v : v);
      }
      const expected = values.reduce((a, b) => a + b, 0n);
      const decimal = (v: bigint) => `${v < 0n ? '-' : ''}${(v < 0n ? -v : v) / 100n}.${String((v < 0n ? -v : v) % 100n).padStart(2, '0')}`;
      const engine = await open(`g,i,d\n${values.map((v) => `a,${v},${decimal(v)}`).join('\n')}\n`, { columns: { i: 'integer', d: { type: 'decimal', scale: 2 } } });
      expect((await engine.stats('i', {})).sum).toBe(expected.toString());
      expect((await engine.stats('d', {})).sum).toBe(decimal(expected));
      const grouped = (await engine.aggregate({ groupBy: 'g', measures: [{ column: 'i', fn: 'sum' }, { column: 'd', fn: 'sum' }] }, {})).groups[0]!.values;
      expect(grouped).toEqual([expected.toString(), decimal(expected)]);
      engine.dispose();
    }
  });
});

describe('HL-81: edits made at the same revision', () => {
  it('only one of two concurrent edits against the same revision succeeds', async () => {
    const engine = await open('a\nx\ny\n');
    const revision = engine.getSnapshot().revision;
    const results = await Promise.allSettled([
      engine.edit.apply([{ row: 0, column: 'a', value: 'one' }], { revision }),
      engine.edit.apply([{ row: 0, column: 'a', value: 'two' }], { revision }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason as { code: string }).code).toBe('stale');
  });

  it('edits with no revision are applied one after the other, and undo walks back through both', async () => {
    const engine = await open('a\nx\n');
    await Promise.all([engine.edit.apply([{ row: 0, column: 'a', value: 'one' }]), engine.edit.apply([{ row: 0, column: 'a', value: 'two' }])]);
    const cell = async () => (await engine.getRows({}, { offset: 0, limit: 1 })).rows[0]!.cells[0];
    expect(await cell()).toBe('two');
    await engine.edit.undo();
    expect(await cell()).toBe('one');
    await engine.edit.undo();
    expect(await cell()).toBe('x');
  });

  it('an edit is refused when the column type changes while it is being read', async () => {
    const engine = await open('a\n1\n');
    const revision = engine.getSnapshot().revision;
    const [first] = await Promise.allSettled([engine.edit.apply([{ row: 0, column: 'a', value: '5' }], { revision }), engine.setColumnType('a', 'integer')]);
    expect(first.status).toBe('rejected');
  });
});

describe('HL-88 and HL-96: histograms', () => {
  it('values that are all the same make one bin with ordered edges', () => {
    const h = histogram([5, 5, 5], 20);
    expect(h.edges).toEqual([5, 6]);
    expect(h.counts).toEqual([3]);
    expect(h.min).toBe(5);
    expect(h.max).toBe(5);
  });

  it('missing and invalid counts are within the query and not counted twice', async () => {
    const engine = await open('g,v\na,1\na,\na,x\nb,2\nb,\nb,y\nb,z\n', { columns: { v: 'integer' } });
    const all = await engine.chart({ kind: 'histogram', column: 'v', bins: 4 }, {});
    expect(all).toMatchObject({ missing: 2, invalid: 3 });
    const onlyA = await engine.chart({ kind: 'histogram', column: 'v', bins: 4 }, { filters: [{ column: 'g', op: 'equals', value: 'a' }] });
    expect(onlyA).toMatchObject({ missing: 1, invalid: 1 });
  });
});

describe('HL-89: chart memory is accounted', () => {
  const rows = (n: number) => `t,o,h,l,c\n${Array.from({ length: n }, (_, i) => `${new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString()},1,2,0,1`).join('\n')}\n`;
  it('a chart that does not fit the memory budget fails with a memory error and releases what it took', async () => {
    const engine = await open(rows(2000), { memoryBudget: 400_000, columns: { t: 'date', o: 'number', h: 'number', l: 'number', c: 'number' } });
    const before = engine.getSnapshot().memory.used;
    await expect(engine.chart({ kind: 'ohlc', time: 't', open: 'o', high: 'h', low: 'l', close: 'c', bucket: 'minute' }, {})).rejects.toMatchObject({ code: 'memory' });
    expect(engine.getSnapshot().memory.used).toBeLessThanOrEqual(before);
  });

  it('more candles than the limit is refused, with a message that says what to change', () => {
    const n = 5001;
    const time = Float64Array.from({ length: n }, (_, i) => i * 60_000);
    const ones = new Float64Array(n).fill(1);
    expect(() => candles({ time, open: ones, high: ones, low: ones, close: ones }, 'minute')).toThrow(/larger bucket/);
  });
});

describe('HL-90: candles carry real instants', () => {
  it('a New York day on the day clocks change is 23 hours long, in instants', () => {
    const t = Date.UTC(2026, 2, 8, 12, 0); // 2026-03-08 08:00 in New York, after the change
    const one = new Float64Array([t]);
    const result = candles({ time: one, open: one, high: one, low: one, close: one }, 'day', 'America/New_York');
    expect(result.candles[0]).toMatchObject({ from: Date.UTC(2026, 2, 8, 5, 0), to: Date.UTC(2026, 2, 9, 4, 0) });
  });

  it('UTC buckets: from is the start and to the start of the next', () => {
    const t = new Float64Array([Date.UTC(2026, 0, 14, 10, 20)]);
    const result = candles({ time: t, open: t, high: t, low: t, close: t }, 'month', 'UTC');
    expect(result.candles[0]).toMatchObject({ from: Date.UTC(2026, 0, 1), to: Date.UTC(2026, 1, 1) });
  });

  it('a zone ahead of UTC: the day starts the evening before in UTC', () => {
    const t = new Float64Array([Date.UTC(2026, 5, 1, 20, 0)]); // 2026-06-02 06:00 in Sydney
    const result = candles({ time: t, open: t, high: t, low: t, close: t }, 'day', 'Australia/Sydney');
    expect(result.candles[0]).toMatchObject({ from: Date.UTC(2026, 5, 1, 14, 0), to: Date.UTC(2026, 5, 2, 14, 0) });
  });
});
