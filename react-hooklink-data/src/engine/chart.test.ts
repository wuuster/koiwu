import { describe, expect, it } from 'vitest';
import { bucketStart, candles, downsample, gridHistogram, histogram, sample, zoneOffset } from './chart';
import { Engine } from './engine';

const nan = NaN;

describe('downsample', () => {
  it('keeps the first, last, lowest and highest of each slice, in order of x', () => {
    const xs = Array.from({ length: 1000 }, (_, i) => i);
    const ys = xs.map((i) => (i === 337 ? 500 : i === 612 ? -500 : Math.sin(i / 20)));
    const out = downsample(xs, ys, 50);
    expect(out.rows).toBe(1000);
    expect(out.points.length).toBeLessThanOrEqual(200);
    expect(out.points.map((p) => p.x)).toEqual([...out.points.map((p) => p.x)].sort((a, b) => a - b));
    expect(out.points.some((p) => p.y === 500)).toBe(true); // the spike is not smoothed away
    expect(out.points.some((p) => p.y === -500)).toBe(true);
    expect(out.points[0]).toMatchObject({ x: 0 });
    expect(out.points.at(-1)).toMatchObject({ x: 999 });
    expect(out.buckets.reduce((sum, b) => sum + b.count, 0)).toBe(1000);
  });

  it('every point says which range it stands for, and what the range held', () => {
    const out = downsample([0, 1, 2, 3, 4, 5, 6, 7], [5, 1, 9, 3, 4, 8, 2, 7], 2);
    expect(out.buckets).toEqual([
      { from: 0, to: 3.5, count: 4, missing: 0, min: 1, max: 9 },
      { from: 3.5, to: 7, count: 4, missing: 0, min: 2, max: 8 },
    ]);
    expect(out.points.every((p) => p.bucket === 0 || p.bucket === 1)).toBe(true);
  });

  it('a slice with only missing values is a gap, rows with no x are left out, and small data is kept whole', () => {
    const out = downsample([0, 1, 2, 3, nan, 5], [1, nan, nan, 4, 9, 6], 6);
    expect(out.skipped).toBe(3);
    expect(out.points.some((p) => p.y === null)).toBe(true);
    expect(out.points.filter((p) => p.y !== null).map((p) => [p.x, p.y])).toEqual([[0, 1], [3, 4], [5, 6]]);
    const small = downsample([1, 2, 3], [4, 5, 6], 600);
    expect(small.points.map((p) => [p.x, p.y])).toEqual([[1, 4], [2, 5], [3, 6]]);
  });

  it('unordered rows come out ordered; one value, and no values, are fine', () => {
    const out = downsample([5, 1, 3, 2, 4], [50, 10, 30, 20, 40], 10);
    expect(out.points.map((p) => p.x)).toEqual([1, 2, 3, 4, 5]);
    expect(downsample([7], [1], 10).points).toEqual([{ x: 7, y: 1, bucket: 0 }]);
    expect(downsample([], [], 10)).toEqual({ points: [], buckets: [], rows: 0, skipped: 0 });
    expect(downsample([nan], [1], 10).skipped).toBe(1);
  });

  it('a million points reduce to a few thousand, quickly, and the extremes survive', () => {
    const n = 1_000_000;
    const xs = new Float64Array(n);
    const ys = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      xs[i] = i;
      ys[i] = Math.sin(i / 1000) * 100 + (i === 654321 ? 1000 : 0);
    }
    const started = performance.now();
    const out = downsample(xs, ys, 800);
    // a guard against a slowdown of an order of magnitude (it takes about 50 ms), not a benchmark: a busy machine must not fail it
    expect(performance.now() - started).toBeLessThan(3000);
    expect(out.points.length).toBeLessThanOrEqual(3200);
    expect(Math.max(...out.points.map((p) => p.y ?? -Infinity))).toBe(1000 + Math.sin(654321 / 1000) * 100);
  });
});

describe('histogram', () => {
  it('equal bins that hold every value once; the top value is in the last bin', () => {
    const out = histogram([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5);
    expect(out.counts.reduce((a, b) => a + b, 0)).toBe(11);
    expect(out.counts).toEqual([2, 2, 2, 2, 3]);
    expect(out.edges).toEqual([0, 2, 4, 6, 8, 10]);
  });
  it('counts missing values apart, copes with one value, and with none', () => {
    expect(histogram([1, nan, 3], 2)).toMatchObject({ counts: [1, 1], missing: 1 });
    expect(histogram([4, 4, 4], 3)).toMatchObject({ edges: [4, 5], counts: [3], min: 4, max: 4 });
    expect(histogram([nan], 3)).toEqual({ edges: [], counts: [], missing: 1, min: null, max: null, bounds: [] });
  });
});

describe('gridHistogram', () => {
  it('bins whole units: wide bins end on the highest value, and few values get a bin each', () => {
    // 0.00 to 1.00 by hundredths, as hundredths: ten bins of ten, the last holds 1.00 too
    const hundredths = Array.from({ length: 101 }, (_, i) => i);
    const wide = gridHistogram(hundredths, 10, 2, true);
    expect(wide.counts).toEqual([10, 10, 10, 10, 10, 10, 10, 10, 10, 11]);
    expect(wide.bounds).toEqual(['0.00', '0.10', '0.20', '0.30', '0.40', '0.50', '0.60', '0.70', '0.80', '0.90', '1.00']);
    expect(wide.lastClosed).toBeUndefined();
    // 1 to 5 in twenty bins: one bin for each of the five values, and every bin is half-open
    const few = gridHistogram([1, 2, 2, 5, nan], 20, 0, true);
    expect(few).toMatchObject({ counts: [1, 2, 0, 0, 1], bounds: ['1', '2', '3', '4', '5', '6'], lastClosed: false, missing: 1, min: 1, max: 5 });
    // one value, and none
    expect(gridHistogram([7, 7], 5, 1, true)).toMatchObject({ counts: [2], bounds: ['0.7', '0.8'], lastClosed: false });
    expect(gridHistogram([nan], 5, 0, true)).toEqual({ edges: [], counts: [], missing: 1, min: null, max: null, bounds: [] });
  });

  it('is exact past 2^52 wide, where plain arithmetic cannot tell neighbours apart', () => {
    const lo = -(2 ** 52) - 8;
    const hi = 2 ** 52 + 6;
    const result = gridHistogram([lo, lo + 1, hi, hi - 1, 0], 4, 0, true);
    expect(result.counts.reduce((a, b) => a + b, 0)).toBe(5);
    expect(result.counts).toEqual([2, 0, 1, 2]);
  });

  it('writes no bounds for dates, whose edges are whole milliseconds', () => {
    const result = gridHistogram([0, 1000, 5000], 5, 0, false);
    expect(result.bounds).toBeUndefined();
    expect(result.edges).toEqual([0, 1000, 2000, 3000, 4000, 5000]);
  });
});

describe('sample', () => {
  it('keeps everything when there is little, and says when it sampled', () => {
    expect(sample([1, 2], [3, 4], 10)).toEqual({ points: [[1, 3], [2, 4]], rows: 2, sampled: false, skipped: 0 });
    const xs = Array.from({ length: 5000 }, (_, i) => i);
    const ys = xs.map((i) => (i === 1234 ? 99999 : i % 7));
    const out = sample(xs, ys, 300);
    expect(out.sampled).toBe(true);
    expect(out.points.length).toBeLessThanOrEqual(300);
    expect(out.rows).toBe(5000);
    expect(Math.max(...out.points.map((p) => p[1]))).toBe(99999);
    expect(Math.max(...out.points.map((p) => p[0]))).toBe(4999);
    expect(Math.min(...out.points.map((p) => p[0]))).toBe(0);
  });
  it('leaves out rows missing either value', () => {
    expect(sample([1, nan, 3], [1, 2, nan], 10)).toMatchObject({ points: [[1, 1]], skipped: 2 });
  });
});

describe('candles', () => {
  const t = (iso: string) => Date.parse(iso);
  it('open is the earliest record, close the latest, whatever the order; high, low and volume combine', () => {
    const out = candles(
      {
        time: [t('2026-03-02T15:00:00Z'), t('2026-03-02T09:30:00Z'), t('2026-03-02T12:00:00Z')],
        open: [13, 10, 12],
        high: [15, 12, 14],
        low: [12, 9, 11],
        close: [14, 11, 13],
        volume: [100, 50, 70],
      },
      'day',
    );
    expect(out.candles).toEqual([{ start: Date.UTC(2026, 2, 2), from: Date.UTC(2026, 2, 2), to: Date.UTC(2026, 2, 3), open: 10, high: 15, low: 9, close: 14, volume: 220, count: 3 }]);
  });
  it('an empty bucket is a gap, not a flat candle', () => {
    const out = candles({ time: [t('2026-03-02T10:00:00Z'), t('2026-03-05T10:00:00Z')], open: [1, 2], high: [2, 3], low: [1, 2], close: [2, 3] }, 'day');
    expect(out.candles.map((c) => new Date(c.start).getUTCDate())).toEqual([2, 5]);
  });
  it('a record with a high below its low is invalid, and one with a missing price is missing', () => {
    const out = candles({ time: [t('2026-03-02T10:00:00Z'), t('2026-03-02T11:00:00Z'), t('2026-03-02T12:00:00Z')], open: [1, 1, nan], high: [1, 0, 2], low: [1, 5, 1], close: [1, 1, 1] }, 'hour');
    expect(out).toMatchObject({ invalid: 1, missing: 1 });
    expect(out.candles).toHaveLength(1);
    expect(out.candles[0]!.volume).toBeNull();
  });
  it('the calendar is the time zone: a late evening in New York is the next day in UTC', () => {
    const when = t('2026-03-02T23:30:00-05:00'); // 04:30 UTC on the 3rd
    expect(new Date(candles({ time: [when], open: [1], high: [1], low: [1], close: [1] }, 'day', 'UTC').candles[0]!.start).getUTCDate()).toBe(3);
    expect(new Date(candles({ time: [when], open: [1], high: [1], low: [1], close: [1] }, 'day', 'America/New_York').candles[0]!.start).getUTCDate()).toBe(2);
  });
  it('buckets by week (Monday), month and year', () => {
    const wall = Date.UTC(2026, 2, 5, 10); // a Thursday
    expect(new Date(bucketStart(wall, 'week')).toISOString()).toBe('2026-03-02T00:00:00.000Z');
    expect(new Date(bucketStart(wall, 'month')).toISOString()).toBe('2026-03-01T00:00:00.000Z');
    expect(new Date(bucketStart(wall, 'year')).toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(new Date(bucketStart(wall, 'minute')).toISOString()).toBe('2026-03-05T10:00:00.000Z');
    expect(new Date(bucketStart(wall + 90_000, 'minute')).toISOString()).toBe('2026-03-05T10:01:00.000Z');
    expect(bucketStart(Date.UTC(1969, 11, 31, 23, 59, 30), 'minute')).toBe(Date.UTC(1969, 11, 31, 23, 59));
  });
  it('time zone offsets follow daylight saving', () => {
    expect(zoneOffset(Date.UTC(2026, 0, 15, 12), 'America/New_York')).toBe(-5 * 3_600_000);
    expect(zoneOffset(Date.UTC(2026, 6, 15, 12), 'America/New_York')).toBe(-4 * 3_600_000);
    expect(zoneOffset(0, 'UTC')).toBe(0);
  });
});

describe('Engine.chart', () => {
  const open = async (text: string, columns = {}) => {
    const engine = new Engine({ columns });
    await engine.open([new File([text], 'd.csv')]);
    return engine;
  };
  const csv = 'day,price,open,high,low,close,vol,label\n2026-01-01,10.50,1,3,0,2,10,a\n2026-01-02,11.25,2,4,1,3,20,b\n2026-01-02,,5,6,4,5,5,c\n2026-01-04,13.00,7,8,6,7,1,d\n';
  const types = { day: 'date', price: { type: 'decimal', scale: 2 }, open: 'number', high: 'number', low: 'number', close: 'number', vol: 'integer' };

  it('a series by date, decimals read as numbers, and a filter narrows it', async () => {
    const engine = await open(csv, types);
    const out = await engine.chart({ kind: 'series', x: 'day', y: 'price', buckets: 100 }, {});
    if (out.kind !== 'series') throw new Error('kind');
    expect(out.points.map((p) => p.y)).toEqual([10.5, 11.25, 13]);
    expect(out.skipped).toBe(1);
    const narrowed = await engine.chart({ kind: 'series', x: 'day', y: 'price' }, { filters: [{ column: 'label', op: 'equals', value: 'a' }] });
    if (narrowed.kind !== 'series') throw new Error('kind');
    expect(narrowed.points).toHaveLength(1);
  });
  it('a histogram, a scatter sample and candles', async () => {
    const engine = await open(csv, types);
    const h = await engine.chart({ kind: 'histogram', column: 'close', bins: 2 }, {});
    expect(h).toMatchObject({ kind: 'histogram', counts: [2, 2] });
    const s = await engine.chart({ kind: 'scatter', x: 'open', y: 'close' }, {});
    expect(s).toMatchObject({ kind: 'scatter', rows: 4, sampled: false });
    const c = await engine.chart({ kind: 'ohlc', time: 'day', open: 'open', high: 'high', low: 'low', close: 'close', volume: 'vol', bucket: 'day' }, {});
    if (c.kind !== 'ohlc') throw new Error('kind');
    expect(c.candles.map((k) => [k.open, k.high, k.low, k.close, k.volume])).toEqual([[1, 3, 0, 2, 10], [2, 6, 1, 5, 25], [7, 8, 6, 7, 1]]);
  });
  it('refuses text columns and unknown columns and zones', async () => {
    const engine = await open(csv, types);
    await expect(engine.chart({ kind: 'series', x: 'day', y: 'label' }, {})).rejects.toMatchObject({ code: 'invalid-query' });
    await expect(engine.chart({ kind: 'series', x: 'day', y: 'nope' }, {})).rejects.toMatchObject({ code: 'invalid-query' });
    await expect(engine.chart({ kind: 'ohlc', time: 'day', open: 'open', high: 'high', low: 'low', close: 'close', bucket: 'day', timeZone: 'Mars/Base' }, {})).rejects.toMatchObject({ code: 'invalid-query' });
  });
});
