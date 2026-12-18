// The numbers behind the charts. Each function takes plain arrays and returns what a chart draws, so each can be tested
// without an engine. None of them sorts the rows: a pass over them, with a fixed amount of memory, is enough.
import type { ChartBucket, ChartResult } from '../types';
import { DataError } from './errors';

export const MAX_BUCKETS = 5000;
export const MAX_BINS = 500;
export const MAX_SCATTER = 10_000;
export const MAX_CANDLES = 5000;

type Series = Extract<ChartResult, { kind: 'series' }>;

/**
 * Downsamples a line to `buckets` equal slices of the x axis. A slice keeps the points with its lowest x (first),
 * highest x (last), lowest y and highest y, so a spike or a dip never disappears, and the points are put in order of x
 * so a line cannot zigzag backwards. A slice where every y is missing is a gap (a null point); a slice with no rows at
 * all is skipped. Rows whose x is missing are left out and counted.
 */
export function downsample(xs: ArrayLike<number>, ys: ArrayLike<number>, buckets: number): Omit<Series, 'kind' | 'revision'> {
  const n = xs.length;
  const count = Math.max(1, Math.min(MAX_BUCKETS, Math.floor(buckets)));
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < n; i++) {
    const x = xs[i]!;
    if (x !== x) continue;
    if (x < lo) lo = x;
    if (x > hi) hi = x;
  }
  if (lo === Infinity) return { points: [], buckets: [], rows: 0, skipped: n };
  const width = hi > lo ? (hi - lo) / count : 1;
  // Per slice: indexes of the first, last, lowest and highest.
  const first = new Int32Array(count).fill(-1);
  const last = new Int32Array(count).fill(-1);
  const low = new Int32Array(count).fill(-1);
  const high = new Int32Array(count).fill(-1);
  const rowsIn = new Uint32Array(count);
  const missing = new Uint32Array(count);
  const seen = new Uint32Array(count);
  let rows = 0;
  let skipped = 0;
  for (let i = 0; i < n; i++) {
    const x = xs[i]!;
    if (x !== x) {
      skipped++;
      continue;
    }
    let b = Math.floor((x - lo) / width);
    if (b >= count) b = count - 1;
    seen[b]!++;
    const y = ys[i]!;
    if (y !== y) {
      missing[b]!++;
      skipped++;
      continue;
    }
    rows++;
    rowsIn[b]!++;
    if (first[b]! < 0 || x < xs[first[b]!]!) first[b] = i;
    if (last[b]! < 0 || x >= xs[last[b]!]!) last[b] = i;
    if (low[b]! < 0 || y < ys[low[b]!]!) low[b] = i;
    if (high[b]! < 0 || y > ys[high[b]!]!) high[b] = i;
  }
  const points: Series['points'] = [];
  const out: ChartBucket[] = [];
  for (let b = 0; b < count; b++) {
    if (seen[b] === 0) continue;
    const index = out.length;
    const from = lo + b * width;
    const to = b === count - 1 ? hi : from + width;
    if (rowsIn[b] === 0) {
      out.push({ from, to, count: 0, missing: missing[b]!, min: null, max: null });
      points.push({ x: (from + to) / 2, y: null, bucket: index });
      continue;
    }
    out.push({ from, to, count: rowsIn[b]!, missing: missing[b]!, min: ys[low[b]!]!, max: ys[high[b]!]! });
    const picks = [...new Set([first[b]!, low[b]!, high[b]!, last[b]!])].sort((p, q) => xs[p]! - xs[q]! || p - q);
    for (const i of picks) points.push({ x: xs[i]!, y: ys[i]!, bucket: index });
  }
  return { points, buckets: out, rows, skipped };
}

/** Equal-width bins from the lowest to the highest value; the last bin includes its upper edge. */
export function histogram(values: ArrayLike<number>, bins: number): Omit<Extract<ChartResult, { kind: 'histogram' }>, 'kind' | 'revision' | 'invalid'> {
  const count = Math.max(1, Math.min(MAX_BINS, Math.floor(bins)));
  let lo = Infinity;
  let hi = -Infinity;
  let missing = 0;
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (v !== v) {
      missing++;
      continue;
    }
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (lo === Infinity) return { edges: [], counts: [], missing, min: null, max: null };
  // Values that are all the same are one bin: equal-width bins of nothing would put the last edge before the others.
  if (hi === lo) return { edges: [lo, lo + 1], counts: [values.length - missing], missing, min: lo, max: hi };
  const width = (hi - lo) / count;
  const counts = new Array<number>(count).fill(0);
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (v !== v) continue;
    let b = Math.floor((v - lo) / width);
    if (b >= count) b = count - 1;
    counts[b]!++;
  }
  const edges = Array.from({ length: count + 1 }, (_, b) => (b === count ? hi : lo + b * width));
  return { edges, counts, missing, min: lo, max: hi };
}

/**
 * Up to `limit` points, taken at an even stride through the rows, with the extremes of both axes kept so the shape
 * and the range are right. Not a density plot: it says it sampled.
 */
export function sample(xs: ArrayLike<number>, ys: ArrayLike<number>, limit: number): Omit<Extract<ChartResult, { kind: 'scatter' }>, 'kind' | 'revision'> {
  const max = Math.max(1, Math.min(MAX_SCATTER, Math.floor(limit)));
  const valid: number[] = [];
  let skipped = 0;
  let i0 = -1, i1 = -1, j0 = -1, j1 = -1;
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i]!;
    const y = ys[i]!;
    if (x !== x || y !== y) {
      skipped++;
      continue;
    }
    valid.push(i);
    if (i0 < 0 || x < xs[i0]!) i0 = i;
    if (i1 < 0 || x > xs[i1]!) i1 = i;
    if (j0 < 0 || y < ys[j0]!) j0 = i;
    if (j1 < 0 || y > ys[j1]!) j1 = i;
  }
  const rows = valid.length;
  if (rows <= max) return { points: valid.map((i) => [xs[i]!, ys[i]!] as [number, number]), rows, sampled: false, skipped };
  const keep = new Set<number>([i0, i1, j0, j1]);
  const stride = rows / (max - keep.size);
  for (let k = 0; k < max - 4; k++) keep.add(valid[Math.floor(k * stride)]!);
  const picked = [...keep].sort((a, b) => a - b);
  return { points: picked.map((i) => [xs[i]!, ys[i]!] as [number, number]), rows, sampled: true, skipped };
}

// ---- candlesticks ----------------------------------------------------------------------------------------------------

const formats = new Map<string, Intl.DateTimeFormat>();
function zoneFormat(timeZone: string) {
  let f = formats.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    formats.set(timeZone, f);
  }
  return f;
}

/** Milliseconds to add to a UTC time to read the clock in `timeZone`. */
export function zoneOffset(utc: number, timeZone: string): number {
  if (timeZone === 'UTC') return 0;
  const parts = Object.fromEntries(zoneFormat(timeZone).formatToParts(new Date(utc)).map((p) => [p.type, p.value]));
  const local = Date.UTC(Number(parts['year']), Number(parts['month']) - 1, Number(parts['day']), Number(parts['hour']), Number(parts['minute']), Number(parts['second']));
  return local - Math.floor(utc / 1000) * 1000;
}

type Unit = 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';

/** The start of the bucket after the one that starts at this wall-clock time. */
export function nextBucket(start: number, unit: Unit): number {
  const d = new Date(start);
  switch (unit) {
    case 'minute':
      return start + 60_000;
    case 'hour':
      return start + 3_600_000;
    case 'day':
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
    case 'week':
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 7);
    case 'month':
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    case 'year':
      return Date.UTC(d.getUTCFullYear() + 1, 0, 1);
  }
}

/** The instant at which the clock in `timeZone` reads this wall-clock time (the first instant after a skipped hour). */
export function wallToInstant(wall: number, timeZone: string): number {
  if (timeZone === 'UTC') return wall;
  const guess = wall - zoneOffset(wall, timeZone);
  return wall - zoneOffset(guess, timeZone);
}

/** The start of the calendar bucket that holds this wall-clock time, as a wall-clock time. */
export function bucketStart(wall: number, unit: Unit): number {
  const d = new Date(wall);
  switch (unit) {
    case 'minute':
      return wall - (((wall % 60_000) + 60_000) % 60_000);
    case 'hour':
      return wall - (((wall % 3_600_000) + 3_600_000) % 3_600_000);
    case 'day':
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
    case 'week': {
      const day = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
      const back = (d.getUTCDay() + 6) % 7; // weeks start on Monday
      return day - back * 86_400_000;
    }
    case 'month':
      return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    case 'year':
      return Date.UTC(d.getUTCFullYear(), 0, 1);
  }
}

export interface OhlcInput {
  time: ArrayLike<number>;
  open: ArrayLike<number>;
  high: ArrayLike<number>;
  low: ArrayLike<number>;
  close: ArrayLike<number>;
  volume?: ArrayLike<number> | undefined;
}

/**
 * Candles per calendar bucket in a time zone. Open is the open of the earliest record in the bucket and close the close
 * of the latest, whatever order the rows came in; high and low are the extremes of the records' highs and lows; volume
 * is the sum. A record with a missing price or time is left out and counted; a record whose high is below its low is
 * reported as invalid. A bucket with no records is not in the answer, so it shows as a gap, not a flat candle.
 */
export function candles(input: OhlcInput, unit: Unit, timeZone = 'UTC'): Omit<Extract<ChartResult, { kind: 'ohlc' }>, 'kind' | 'revision'> {
  interface Acc {
    open: number;
    openAt: number;
    close: number;
    closeAt: number;
    high: number;
    low: number;
    volume: number;
    hasVolume: boolean;
    count: number;
  }
  const by = new Map<number, Acc>();
  const offsets = new Map<number, number>();
  let missing = 0;
  let invalid = 0;
  const n = input.time.length;
  for (let i = 0; i < n; i++) {
    const t = input.time[i]!;
    const o = input.open[i]!, h = input.high[i]!, l = input.low[i]!, c = input.close[i]!;
    if (t !== t || o !== o || h !== h || l !== l || c !== c) {
      missing++;
      continue;
    }
    if (h < l) {
      invalid++;
      continue;
    }
    let offset = 0;
    if (timeZone !== 'UTC') {
      const hour = Math.floor(t / 3_600_000);
      let known = offsets.get(hour);
      if (known === undefined) {
        known = zoneOffset(hour * 3_600_000, timeZone);
        offsets.set(hour, known);
      }
      offset = known;
    }
    const start = bucketStart(t + offset, unit);
    const v = input.volume ? input.volume[i]! : NaN;
    let a = by.get(start);
    if (!a) {
      if (by.size >= MAX_CANDLES) throw new DataError('limit-groups', `more than ${MAX_CANDLES.toLocaleString('en-US')} candles; choose a larger bucket or filter to a shorter time`);
      a = { open: o, openAt: t, close: c, closeAt: t, high: h, low: l, volume: 0, hasVolume: false, count: 0 };
      by.set(start, a);
    }
    a.count++;
    if (t < a.openAt) {
      a.open = o;
      a.openAt = t;
    }
    if (t >= a.closeAt) {
      a.close = c;
      a.closeAt = t;
    }
    if (h > a.high) a.high = h;
    if (l < a.low) a.low = l;
    if (v === v) {
      a.volume += v;
      a.hasVolume = true;
    }
  }
  const out = [...by.entries()]
    .sort((p, q) => p[0] - q[0])
    .map(([start, a]) => ({
      start,
      from: wallToInstant(start, timeZone),
      to: wallToInstant(nextBucket(start, unit), timeZone),
      open: a.open,
      high: a.high,
      low: a.low,
      close: a.close,
      volume: a.hasVolume ? a.volume : null,
      count: a.count,
    }));
  return { candles: out, timeZone, missing, invalid };
}
