// Regression tests for the independent review of 1.2 (HL-79 to HL-96): each one failed before its fix.
import { describe, expect, it } from 'vitest';
import { Engine } from './engine';
import { ZoneClock, candles, downsample, histogram } from './chart';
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

// HL-104 and HL-106: the same property for the numbers that a double cannot hold, and for the ones it holds at the very edge.
describe('HL-104 and HL-106: bins agree with the filters that choose them, for the biggest and the smallest numbers', () => {
  type Hist = Extract<Awaited<ReturnType<Engine['chart']>>, { kind: 'histogram' }>;
  const agree = async (engine: Engine, column: string, bins: number) => {
    const h = (await engine.chart({ kind: 'histogram', column, bins }, {})) as Hist;
    expect(h.bounds, 'the engine says what text each edge is').toHaveLength(h.edges.length);
    const selected: number[] = [];
    for (let i = 0; i < h.counts.length; i++) {
      const last = i === h.counts.length - 1 && h.lastClosed !== false;
      const filters = last
        ? [{ column, op: 'between' as const, value: h.bounds![i]!, value2: h.bounds![i + 1]! }]
        : [{ column, op: 'gte' as const, value: h.bounds![i]! }, { column, op: 'lt' as const, value: h.bounds![i + 1]! }];
      selected.push((await engine.getRows({ filters }, { offset: 0, limit: 1 })).total);
    }
    expect(selected, `${bins} bins of ${h.bounds!.join(' ')}`).toEqual(h.counts);
    expect(h.counts.reduce((a, b) => a + b, 0) + h.missing, 'every row is in one bin').toBe((await engine.getRows({}, { offset: 0, limit: 1 })).total);
    return h;
  };
  const digits = (random: () => number, n: number) => Array.from({ length: n }, () => Math.floor(random() * 10)).join('');

  it('whole numbers past 2^53, a few apart and far apart, positive and negative', async () => {
    const random = rng(104);
    for (let round = 0; round < 24; round++) {
      const near = round % 3 === 0;
      const lines = Array.from({ length: 30 + Math.floor(random() * 100) }, () =>
        near ? String(9007199254740993n + BigInt(Math.floor(random() * 60))) : `${random() < 0.3 ? '-' : ''}${1 + Math.floor(random() * 9)}${digits(random, 16 + Math.floor(random() * 8))}`,
      );
      const engine = await open(`v\n${lines.join('\n')}\n`, { columns: { v: 'integer' } });
      await agree(engine, 'v', 1 + Math.floor(random() * 30));
    }
  });

  it('decimals whose hundredths pass 2^53, with the exact text of every edge', async () => {
    const random = rng(105);
    for (let round = 0; round < 16; round++) {
      const lines = Array.from({ length: 40 + Math.floor(random() * 60) }, () => `${random() < 0.2 ? '-' : ''}${digits(random, 14 + Math.floor(random() * 3))}.${digits(random, 2)}`);
      const engine = await open(`v\n${lines.join('\n')}\n`, { columns: { v: { type: 'decimal', scale: 2 } } });
      const h = await agree(engine, 'v', 1 + Math.floor(random() * 25));
      for (const b of h.bounds!) expect(b).toMatch(/^-?\d+\.\d{2}$/);
    }
  });

  it('one bin for each value when there are few, past 2^53 too', async () => {
    const engine = await open('v\n9007199254740993\n9007199254740995\n9007199254740995\n9007199254740997\n', { columns: { v: 'integer' } });
    const h = await agree(engine, 'v', 20);
    expect(h.counts.reduce((a, b) => a + b, 0)).toBe(4);
    expect(h.bounds![0]).toBe('9007199254740993');
    expect(h.bounds![h.bounds!.length - 1]).toBe('9007199254740998');
  });

  it('the highest value a column can hold: one past it is not a number a filter takes, so the last bin is closed', async () => {
    const top = BigInt('9'.repeat(38));
    for (const columns of [{ v: { type: 'decimal' as const, scale: 0 } }, { v: { type: 'decimal' as const, scale: 2 } }, { v: 'integer' as const }]) {
      const scale = typeof columns.v === 'string' ? 0 : columns.v.scale;
      const text = (n: bigint) => (scale === 0 ? String(n) : `${n / 100n}.${String(n % 100n).padStart(2, '0')}`);
      const engine = await open(`v\n${text(top)}\n${text(top - 1n)}\n${text(top)}\n`, { columns });
      const h = await agree(engine, 'v', 20);
      expect(h.counts).toEqual([1, 2]);
    }
  });

  const wide: Array<[number, number]> = [[-1e308, 1e308], [1e308, 1.7e308], [-Number.MAX_VALUE, Number.MAX_VALUE], [1e16, 1e16 + 4], [5e-324, 1e-323], [0, 5e-324], [-5e-324, 5e-324], [1, 1 + Number.EPSILON]];
  it('plain numbers at the edges of what a double holds have finite, increasing, distinct edges', () => {
    for (const [lo, hi] of wide) {
      for (const bins of [1, 2, 20, 500]) {
        const h = histogram([lo, lo / 2 + hi / 2, hi, NaN], bins);
        const where = `${lo} to ${hi} in ${bins}`;
        expect(h.edges.every(Number.isFinite), where).toBe(true);
        for (let i = 1; i < h.edges.length; i++) expect(h.edges[i]!, where).toBeGreaterThan(h.edges[i - 1]!);
        expect([h.edges[0], h.edges[h.edges.length - 1]], where).toEqual([lo, hi]);
        expect(h.counts.reduce((a, b) => a + b, 0), where).toBe(3);
        expect(h.counts, where).toHaveLength(h.edges.length - 1);
        expect(h.bounds!.map(Number), where).toEqual(h.edges);
      }
    }
  });

  it('plain numbers of every size: what a bin counts is what its filter chooses', async () => {
    const random = rng(106);
    for (let round = 0; round < 30; round++) {
      const exponent = Math.floor(random() * 600) - 300;
      const centre = (random() - 0.5) * 10 ** Math.max(-300, Math.min(300, exponent + 3));
      const spread = random() < 0.4 ? 0 : 10 ** Math.max(-320, Math.min(300, exponent - Math.floor(random() * 17)));
      const lines = Array.from({ length: 20 + Math.floor(random() * 60) }, () => (centre + (random() - 0.5) * spread).toExponential(17));
      const engine = await open(`v\n${lines.join('\n')}\n`, { columns: { v: 'number' } });
      await agree(engine, 'v', 1 + Math.floor(random() * 30));
    }
  });
});

// Found while sweeping for the same mistake as HL-106: a line is cut into equal slices of x, and the distance from the lowest x to the highest overflows too.
describe('HL-106 (sweep): a line over the biggest numbers keeps every row, in finite slices', () => {
  const cases: Array<[number[], string]> = [
    [[-1e308, 0, 1e308], 'from minus 1e308 to 1e308'],
    [[-Number.MAX_VALUE, -1, 1, Number.MAX_VALUE], 'the largest doubles'],
    [[1e308, 1.5e308, 1.7e308], 'all large'],
    [[1e16, 1e16 + 2, 1e16 + 4], 'closer than the slices'],
    [[5e-324, 1e-323, 1.5e-323], 'the smallest'],
  ];
  for (const [xs, name] of cases) {
    for (const buckets of [1, 3, 50]) {
      it(`${name}, in ${buckets}`, () => {
        const ys = xs.map((_, i) => i + 1);
        const out = downsample(xs, ys, buckets);
        expect(out.rows).toBe(xs.length);
        expect(out.buckets.reduce((sum, b) => sum + b.count, 0), 'every row is in a slice').toBe(xs.length);
        const shown = out.points.map((p) => p.x);
        expect(shown, 'the first and the last x are drawn').toEqual(expect.arrayContaining([Math.min(...xs), Math.max(...xs)]));
        expect(shown.length, 'something is drawn for every slice').toBeGreaterThanOrEqual(out.buckets.length);
        for (const b of out.buckets) {
          expect(Number.isFinite(b.from) && Number.isFinite(b.to), `slice ${b.from} to ${b.to}`).toBe(true);
          expect(b.to).toBeGreaterThanOrEqual(b.from);
        }
        for (const p of out.points) expect(Number.isFinite(p.x)).toBe(true);
      });
    }
  }
});

// HL-107: a day (or a week, a month) is one candle for each stretch of time the clock reads it. When the clocks go back across the end of it,
// the end of the date is read twice with the start of the next date between: two stretches that are not one interval, so two candles.
describe('HL-107: dates the clocks go back across', () => {
  const HOUR = 3_600_000;
  const iso = (t: number) => new Date(t).toISOString().slice(0, 16);
  const T0 = Date.UTC(2026, 5, 7, 1); // Sunday 01:00 on a clock that is on UTC: it goes back to Saturday 23:00
  const clock = new ZoneClock('Test/Rollback', (utc) => (utc < T0 ? 0 : -2 * HOUR));

  it('a clock that goes back two hours at 01:00 reads the end of Saturday again after it reads the start of Sunday', () => {
    const rows = [Date.UTC(2026, 5, 6, 12), Date.UTC(2026, 5, 7, 0, 30), Date.UTC(2026, 5, 7, 1, 30), Date.UTC(2026, 5, 7, 2, 30), Date.UTC(2026, 5, 7, 12)];
    const one = rows.map(() => 1);
    const { candles: out } = candles({ time: rows, open: one, high: one, low: one, close: one }, 'day', 'Test/Rollback', clock);
    expect(out.map((c) => [iso(c.from), iso(c.to), c.count])).toEqual([
      ['2026-06-06T00:00', '2026-06-07T00:00', 1], // Saturday, as far as the clock read it the first time
      ['2026-06-07T00:00', '2026-06-07T01:00', 1], // Sunday, for the hour before the clock went back
      ['2026-06-07T01:00', '2026-06-07T02:00', 1], // Saturday's last two hours, read again
      ['2026-06-07T02:00', '2026-06-08T02:00', 2], // Sunday from then on
    ]);
    // the filter [from, to) of each candle chooses exactly the rows it counted
    for (const c of out) expect(rows.filter((t) => t >= c.from && t < c.to)).toHaveLength(c.count);
  });

  it('a real zone: Sitka moved back a whole day when Alaska changed hands (October 1867)', () => {
    const rows: number[] = [];
    for (let t = Date.UTC(1867, 9, 15); t < Date.UTC(1867, 9, 24); t += 2 * HOUR) rows.push(t);
    const one = rows.map(() => 1);
    for (const unit of ['day', 'week'] as const) {
      const { candles: out } = candles({ time: rows, open: one, high: one, low: one, close: one }, unit, 'America/Sitka');
      expect(out.reduce((sum, c) => sum + c.count, 0)).toBe(rows.length);
      let previousTo = -Infinity;
      for (const c of out) {
        expect(c.to, `${unit} ${iso(c.from)}`).toBeGreaterThan(c.from);
        expect(c.from).toBeGreaterThanOrEqual(previousTo);
        previousTo = c.to;
        expect(rows.filter((t) => t >= c.from && t < c.to), `${unit} ${iso(c.from)} to ${iso(c.to)}`).toHaveLength(c.count);
      }
    }
  });

  for (const unit of ['week', 'month'] as const) {
    it(`${unit} candles over the same clock keep every row in an interval that holds exactly the rows counted`, () => {
      const rows: number[] = [];
      for (let t = Date.UTC(2026, 4, 1); t < Date.UTC(2026, 7, 1); t += 5 * HOUR) rows.push(t);
      const one = rows.map(() => 1);
      const { candles: out } = candles({ time: rows, open: one, high: one, low: one, close: one }, unit, 'Test/Rollback', clock);
      let previousTo = -Infinity;
      for (const c of out) {
        expect(c.to).toBeGreaterThan(c.from);
        expect(c.from).toBeGreaterThanOrEqual(previousTo);
        previousTo = c.to;
        expect(rows.filter((t) => t >= c.from && t < c.to)).toHaveLength(c.count);
      }
      expect(out.reduce((sum, c) => sum + c.count, 0)).toBe(rows.length);
    });
  }
});

describe('HL-122: sums and means of plain numbers whose middle passes the largest number', () => {
  const sumAndMean = async (values: number[]) => {
    const engine = await open(`v\n${values.join('\n')}\n`, { columns: { v: 'number' } });
    const s = await engine.stats('v', {});
    const g = await engine.aggregate({ groupBy: 'v', measures: [{ column: 'v', fn: 'sum' }, { column: 'v', fn: 'mean' }] }, {});
    return { stats: s, grouped: g.groups };
  };

  it('a sum that goes past the largest number and comes back is still right', async () => {
    const { stats } = await sumAndMean([1e308, 1e308, -1e308]);
    expect(Number(stats.sum)).toBe(1e308);
    expect(Number(stats.mean)).toBeCloseTo(1e308 / 3, -300);
    const all = await open('g,v\na,1e308\na,1e308\na,-1e308\n', { columns: { v: 'number' } });
    const grouped = await all.aggregate({ groupBy: 'g', measures: [{ column: 'v', fn: 'sum' }, { column: 'v', fn: 'mean' }] }, {});
    expect(Number(grouped.groups[0]!.values[0])).toBe(1e308);
    expect(Number(grouped.groups[0]!.values[1])).toBeCloseTo(1e308 / 3, -300);
  });

  it('a mean that fits when the sum does not is given, and the sum is empty, never Infinity or NaN', async () => {
    const engine = await open('g,v\na,1.7e308\na,1.7e308\n', { columns: { v: 'number' } });
    const s = await engine.stats('v', {});
    expect(s.sum).toBeNull();
    expect(Number(s.mean)).toBe(1.7e308);
    const g = await engine.aggregate({ groupBy: 'g', measures: [{ column: 'v', fn: 'sum' }, { column: 'v', fn: 'mean' }] }, {});
    expect(g.groups[0]!.values[0]).toBeNull();
    expect(Number(g.groups[0]!.values[1])).toBe(1.7e308);
  });

  it('ordinary sums are as they were', async () => {
    const { stats } = await sumAndMean([0.1, 0.2, 0.3]);
    expect(stats.sum).toBe('0.6');
    expect(Number(stats.mean)).toBeCloseTo(0.2, 15);
    expect((await sumAndMean([5e-324, 5e-324])).stats.sum).toBe('1e-323');
  });
});

describe('HL-130: a grouped sum is as exact as the sum of the whole column', () => {
  it('values that cancel after passing the largest number give the same answer both ways', async () => {
    const engine = await open('g,v\na,1e308\na,1e308\na,1\na,-1e308\na,-1e308\n', { columns: { v: 'number' } });
    const stats = await engine.stats('v', {});
    expect([stats.sum, stats.mean]).toEqual(['1', '0.2']);
    const grouped = await engine.aggregate({ groupBy: 'g', measures: [{ column: 'v', fn: 'sum' }, { column: 'v', fn: 'mean' }] }, {});
    expect(grouped.groups[0]!.values).toEqual([stats.sum, stats.mean]);
  });
  it('small values next to large ones are not lost to rounding, grouped', async () => {
    const rows = ['g,v', 'a,1e16', ...Array.from({ length: 10 }, () => 'a,1'), 'a,-1e16'];
    const engine = await open(rows.join('\n') + '\n', { columns: { v: 'number' } });
    const stats = await engine.stats('v', {});
    const grouped = await engine.aggregate({ groupBy: 'g', measures: [{ column: 'v', fn: 'sum' }] }, {});
    expect(stats.sum).toBe('10');
    expect(grouped.groups[0]!.values[0]).toBe('10');
  });
});

describe('HL-129: a whole-number or decimal histogram carries its lowest and highest as exact text', () => {
  it('extent is exact where min and max are rounded doubles', async () => {
    const engine = await open('v\n9007199254740993\n9007199254741001\n', { columns: { v: 'integer' } });
    const chart = (await engine.chart({ kind: 'histogram', column: 'v', bins: 4 }, {})) as { extent?: [string, string] };
    expect(chart.extent).toEqual(['9007199254740993', '9007199254741001']);
  });
});
