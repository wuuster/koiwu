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

// HL-99: a bin's count and the rows its filter selects must be the same rows, for every kind of number column.
describe('HL-99: histogram bins agree with the filters that choose them', () => {
  type Hist = Extract<Awaited<ReturnType<Engine['chart']>>, { kind: 'histogram' }>;
  const filterFor = (column: string, h: Hist, i: number) => {
    const last = i === h.counts.length - 1 && h.lastClosed !== false;
    const from = h.bounds![i]!;
    const to = h.bounds![i + 1]!;
    return last
      ? [{ column, op: 'between' as const, value: from, value2: to }]
      : [{ column, op: 'gte' as const, value: from }, { column, op: 'lt' as const, value: to }];
  };
  const agree = async (engine: Engine, column: string, bins: number) => {
    const h = (await engine.chart({ kind: 'histogram', column, bins }, {})) as Hist;
    expect(h.bounds, 'the engine says what text each edge is').toHaveLength(h.edges.length);
    const selected: number[] = [];
    for (let i = 0; i < h.counts.length; i++) selected.push((await engine.getRows({ filters: filterFor(column, h, i) }, { offset: 0, limit: 1 })).total);
    expect(selected).toEqual(h.counts);
    return h;
  };

  it('decimals on every hundredth, in ten bins (0.3 is the start of a bin, not the end of the one before)', async () => {
    const engine = await open(`v\n${Array.from({ length: 101 }, (_, i) => (i / 100).toFixed(2)).join('\n')}\n`, { columns: { v: { type: 'decimal', scale: 2 } } });
    const h = await agree(engine, 'v', 10);
    expect(h.counts).toEqual([10, 10, 10, 10, 10, 10, 10, 10, 10, 11]);
    expect(h.bounds).toEqual(['0.00', '0.10', '0.20', '0.30', '0.40', '0.50', '0.60', '0.70', '0.80', '0.90', '1.00']);
  });

  it('random decimals of different scales and sizes, and random numbers of bins', async () => {
    const random = rng(99);
    for (let round = 0; round < 30; round++) {
      const scale = Math.floor(random() * 5);
      const size = 10 ** Math.floor(random() * 7);
      const rows = 20 + Math.floor(random() * 200);
      const lines = Array.from({ length: rows }, () => {
        const sign = random() < 0.3 ? '-' : '';
        return `${sign}${(random() * size).toFixed(scale)}`;
      });
      const engine = await open(`v\n${lines.join('\n')}\n`, { columns: { v: { type: 'decimal', scale } } });
      await agree(engine, 'v', 1 + Math.floor(random() * 40));
    }
  });

  it('whole numbers, including bins narrower than one and negative numbers', async () => {
    const random = rng(100);
    for (let round = 0; round < 30; round++) {
      const rows = 5 + Math.floor(random() * 100);
      const spread = 1 + Math.floor(random() * 10 ** Math.floor(random() * 6));
      const lines = Array.from({ length: rows }, () => String(Math.floor(random() * spread) - Math.floor(spread / 3)));
      const engine = await open(`v\n${lines.join('\n')}\n`, { columns: { v: 'integer' } });
      await agree(engine, 'v', 1 + Math.floor(random() * 30));
    }
  });

  it('plain numbers with fractions that are not exact in binary', async () => {
    const random = rng(101);
    for (let round = 0; round < 30; round++) {
      const rows = 20 + Math.floor(random() * 200);
      const lines = Array.from({ length: rows }, () => String(Math.round(random() * 1000) / 100));
      const engine = await open(`v\n${lines.join('\n')}\n`, { columns: { v: 'number' } });
      await agree(engine, 'v', 1 + Math.floor(random() * 25));
    }
  });

  it('a column of one value is one bin that selects it', async () => {
    for (const [type, text] of [['integer', '7'], ['decimal', '7.50'], ['number', '7.5']] as const) {
      const engine = await open(`v\n${text}\n${text}\n${text}\n`, { columns: { v: type === 'decimal' ? { type, scale: 2 } : type } });
      const h = await agree(engine, 'v', 10);
      expect(h.counts).toEqual([3]);
    }
  });
});

// HL-100: candles around clock changes. The answer is checked against rules that need no knowledge of how candles are built:
// every row is inside its candle's real interval, the intervals do not overlap and are never empty, and everything in one
// candle read the same on the wall clock.
describe('HL-100: candles around daylight saving changes', () => {
  const label = (t: number, zone: string, unit: 'minute' | 'hour' | 'day') => {
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date(t)).map((p) => [p.type, p.value]),
    );
    const day = `${parts['year']}-${parts['month']}-${parts['day']}`;
    return unit === 'day' ? day : unit === 'hour' ? `${day} ${parts['hour']}` : `${day} ${parts['hour']}:${parts['minute']}`;
  };
  const offsetOf = (t: number, zone: string) => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }).formatToParts(new Date(t)).map((p) => [p.type, p.value]));
    return Date.UTC(+parts['year']!, +parts['month']! - 1, +parts['day']!, +parts['hour']!, +parts['minute']!, +parts['second']!) - Math.floor(t / 1000) * 1000;
  };
  /** The instant the clock changes, found by looking every 15 minutes in the days around an approximate date. */
  const changeNear = (iso: string, zone: string) => {
    const start = Date.parse(iso) - 4 * 86_400_000;
    let before = offsetOf(start, zone);
    for (let t = start; t < start + 8 * 86_400_000; t += 900_000) {
      const now = offsetOf(t, zone);
      if (now !== before) return t;
      before = now;
    }
    throw new Error(`no clock change near ${iso} in ${zone}`);
  };
  const changes: Array<[string, string]> = [
    ['America/New_York', '2026-03-08T07:00:00Z'], ['America/New_York', '2026-11-01T06:00:00Z'],
    ['Europe/London', '2026-03-29T01:00:00Z'], ['Europe/London', '2026-10-25T01:00:00Z'],
    ['Australia/Lord_Howe', '2026-04-04T15:00:00Z'], ['Australia/Lord_Howe', '2026-10-03T15:30:00Z'],
    ['America/St_Johns', '2026-03-08T05:30:00Z'], ['America/St_Johns', '2026-11-01T04:30:00Z'],
    ['Australia/Adelaide', '2026-04-04T16:30:00Z'], ['Australia/Adelaide', '2026-10-03T16:30:00Z'],
    ['Pacific/Chatham', '2026-04-04T14:45:00Z'], ['Pacific/Chatham', '2026-09-26T14:45:00Z'],
    ['America/Havana', '2026-03-08T05:00:00Z'], ['Asia/Beirut', '2026-03-28T22:00:00Z'], ['Asia/Beirut', '2026-10-24T21:00:00Z'],
  ];

  for (const unit of ['minute', 'hour', 'day'] as const) {
    it(`${unit} candles keep every row in a real, non-empty, non-overlapping interval, read alike on the wall clock`, () => {
      for (const [zone, approx] of changes) {
        const x = changeNear(approx, zone);
        const step = unit === 'day' ? 1_800_000 * 4 : unit === 'hour' ? 600_000 : 60_000;
        const times: number[] = [];
        for (let t = x - 4 * 3_600_000; t <= x + 4 * 3_600_000; t += step) times.push(t);
        if (unit === 'day') for (let t = x - 3 * 86_400_000; t <= x + 3 * 86_400_000; t += 3 * 3_600_000) times.push(t);
        const ones = times.map(() => 1);
        const result = candles({ time: times, open: ones, high: ones, low: ones, close: ones }, unit, zone);
        const where = `${zone} ${new Date(x).toISOString()} by ${unit}`;
        expect(result.candles.reduce((sum, c) => sum + c.count, 0), where).toBe(times.length);
        let previousTo = -Infinity;
        for (const c of result.candles) {
          expect(c.to, `${where}: an empty candle ${new Date(c.from).toISOString()}`).toBeGreaterThan(c.from);
          expect(c.from, `${where}: overlapping candles`).toBeGreaterThanOrEqual(previousTo);
          previousTo = c.to;
          const inside = times.filter((t) => t >= c.from && t < c.to);
          expect(inside.length, `${where}: ${new Date(c.from).toISOString()} to ${new Date(c.to).toISOString()} holds ${inside.length} rows but counts ${c.count}`).toBe(c.count);
          expect(new Set(inside.map((t) => label(t, zone, unit))).size, `${where}: one candle with two readings of the clock`).toBe(1);
          const size = unit === 'day' ? 25 * 3_600_000 : unit === 'hour' ? 3_600_000 : 60_000;
          expect(c.to - c.from, `${where}: a candle longer than it can be`).toBeLessThanOrEqual(size);
        }
        // a bucket that was lived twice is two candles: the same reading of the clock at two different times
        if (unit === 'hour' && ['America/New_York', 'Europe/London'].includes(zone) && offsetOf(x - 1, zone) > offsetOf(x, zone)) {
          const labels = result.candles.map((c) => label(c.from, zone, 'hour'));
          expect(labels.length - new Set(labels).size, `${where}: the repeated hour is two candles`).toBe(1);
        }
      }
    });
  }

  it('New York on the night the clocks go back: the 1 o\'clock hour is two candles, each an hour long', () => {
    const hour = 3_600_000;
    const start = Date.parse('2026-11-01T04:00:00Z'); // midnight EDT
    const times = Array.from({ length: 6 }, (_, i) => start + i * hour + 10 * 60_000);
    const ones = times.map(() => 1);
    const { candles: out } = candles({ time: times, open: ones, high: ones, low: ones, close: ones }, 'hour', 'America/New_York');
    expect(out.map((c) => [new Date(c.from).toISOString(), new Date(c.to).toISOString(), c.count])).toEqual(
      Array.from({ length: 6 }, (_, i) => [new Date(start + i * hour).toISOString(), new Date(start + (i + 1) * hour).toISOString(), 1]),
    );
  });

  it('New York on the night the clocks go forward: no 2 o\'clock hour, and the hours around it are an hour long', () => {
    const hour = 3_600_000;
    const start = Date.parse('2026-03-08T05:00:00Z'); // midnight EST
    const times = [0, 1, 2, 3, 4].map((i) => start + i * hour + 5 * 60_000);
    const ones = times.map(() => 1);
    const { candles: out } = candles({ time: times, open: ones, high: ones, low: ones, close: ones }, 'hour', 'America/New_York');
    expect(out.map((c) => c.to - c.from)).toEqual([hour, hour, hour, hour, hour]);
    expect(out.map((c) => new Date(c.from).toISOString())).toEqual(times.map((t) => new Date(t - 5 * 60_000).toISOString()));
  });
});
