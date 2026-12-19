// The numbers behind the charts. Each function takes plain arrays and returns what a chart draws, so each can be tested
// without an engine. None of them sorts the rows: a pass over them, with a fixed amount of memory, is enough.
import type { ChartBucket, ChartResult } from '../types';
import { formatScaled } from './decimal';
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

type Histogram = Omit<Extract<ChartResult, { kind: 'histogram' }>, 'kind' | 'revision' | 'invalid'>;

/**
 * Equal-width bins from the lowest to the highest value, for numbers that are not exact (a `number` column). A bin holds its lower
 * edge and not its upper one, except the last bin, which holds both. Values are counted by comparing them with the edges, the same
 * comparison the filter that chooses a bin makes, so the count and the rows chosen cannot differ by a rounding error.
 */
export function histogram(values: ArrayLike<number>, bins: number): Histogram {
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
  if (lo === Infinity) return { edges: [], counts: [], missing, min: null, max: null, bounds: [] };
  // Values that are all the same are one bin: equal-width bins of nothing would put the last edge before the others.
  if (hi === lo) return { edges: [lo, lo + 1], counts: [values.length - missing], missing, min: lo, max: hi, bounds: [String(lo), String(lo)] };
  const width = (hi - lo) / count;
  const edges = Array.from({ length: count + 1 }, (_, b) => (b === count ? hi : lo + b * width));
  const counts = new Array<number>(count).fill(0);
  for (let i = 0; i < values.length; i++) {
    const v = values[i]!;
    if (v !== v) continue;
    // the last edge that is not above the value (a binary search, so that 500 bins stay cheap)
    let a = 0;
    let z = count - 1;
    while (a < z) {
      const mid = (a + z + 1) >> 1;
      if (edges[mid]! <= v) a = mid;
      else z = mid - 1;
    }
    counts[a]!++;
  }
  return { edges, counts, missing, min: lo, max: hi, bounds: edges.map(String) };
}

/**
 * The same bins for whole numbers and decimals (and dates), counted as whole units of the column's last place, so a bin's edges are
 * values the column can have and the count is exact. `units` are whole numbers (a decimal of scale 2 is its hundredths), NaN where
 * missing. When there are no more possible values between the lowest and the highest than bins, each bin is one value (and every
 * bin, the last too, is half-open). Otherwise bins are `ceil((highest - lowest) / bins)` units wide, so there can be fewer than asked
 * for, and the last is closed. `exact` writes each edge as the text a filter reads (not for dates).
 */
export function gridHistogram(units: ArrayLike<number>, bins: number, scale: number, exact: boolean): Histogram {
  const count = Math.max(1, Math.min(MAX_BINS, Math.floor(bins)));
  const div = 10 ** scale;
  let lo = Infinity;
  let hi = -Infinity;
  let missing = 0;
  for (let i = 0; i < units.length; i++) {
    const v = units[i]!;
    if (v !== v) {
      missing++;
      continue;
    }
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  if (lo === Infinity) return { edges: [], counts: [], missing, min: null, max: null, ...(exact ? { bounds: [] } : {}) };
  const loN = BigInt(lo);
  const hiN = BigInt(hi);
  const distance = hiN - loN;
  const each = distance + 1n <= BigInt(count); // one bin for each value the column could have
  const per = each ? 1n : (distance + BigInt(count) - 1n) / BigInt(count);
  const n = each ? Number(distance) + 1 : Number((distance + per - 1n) / per);
  const counts = new Array<number>(n).fill(0);
  if (distance <= 2n ** 52n) {
    const width = Number(per);
    for (let i = 0; i < units.length; i++) {
      const v = units[i]!;
      if (v !== v) continue;
      counts[Math.min(n - 1, Math.floor((v - lo) / width))]!++;
    }
  } else {
    for (let i = 0; i < units.length; i++) {
      const v = units[i]!;
      if (v !== v) continue;
      counts[Math.min(n - 1, Number((BigInt(v) - loN) / per))]!++;
    }
  }
  // the edges: lowest + k widths; then the last, which is the highest (closed), or one past it (every bin half-open)
  const at = (b: number) => (b < n ? loN + BigInt(b) * per : each ? hiN + 1n : hiN);
  const edges = Array.from({ length: n + 1 }, (_, b) => Number(at(b)) / div);
  return {
    edges,
    counts,
    missing,
    min: lo / div,
    max: hi / div,
    ...(exact ? { bounds: Array.from({ length: n + 1 }, (_, b) => formatScaled(at(b), scale)) } : {}),
    ...(each ? { lastClosed: false } : {}),
  };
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

const DAY = 86_400_000;
/** Offsets are looked up a window at a time: the clock is read every two days, and a change found between two readings is located to the second. */
const WINDOW = 32 * DAY;
const PROBE = 2 * DAY;

/**
 * What the clock in a time zone reads at any instant, found exactly: where it changes (a daylight saving change, in whole seconds)
 * and what it changes to. Looked up a month at a time and kept, so a million rows cost a few hundred readings of the zone.
 * Assumes the clock changes at most once in two days, which is true of every zone in the time zone database.
 */
export class ZoneClock {
  private readonly windows = new Map<number, { base: number; changes: Array<[number, number]> }>();
  constructor(readonly timeZone: string) {}

  private window(index: number) {
    let w = this.windows.get(index);
    if (w) return w;
    const start = index * WINDOW;
    let known = zoneOffset(start, this.timeZone);
    w = { base: known, changes: [] };
    for (let at = start + PROBE; at <= start + WINDOW; at += PROBE) {
      const now = zoneOffset(at, this.timeZone);
      if (now === known) continue;
      // the change is in (at - PROBE, at]: the first whole second that reads differently
      let lo = Math.floor((at - PROBE) / 1000);
      let hi = Math.floor(at / 1000);
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (zoneOffset(mid * 1000, this.timeZone) === known) lo = mid;
        else hi = mid;
      }
      w.changes.push([hi * 1000, now]);
      known = now;
    }
    this.windows.set(index, w);
    return w;
  }

  /** Milliseconds to add to this UTC time to read the clock. */
  offset(utc: number): number {
    const w = this.window(Math.floor(utc / WINDOW));
    let offset = w.base;
    for (const [at, to] of w.changes) if (utc >= at) offset = to;
    return offset;
  }

  /** The first instant after `after`, up to `until`, at which the clock changes; null if it does not. */
  changeIn(after: number, until: number): number | null {
    const was = this.offset(after);
    if (this.offset(until) === was) return null;
    let lo = Math.floor(after / 1000);
    let hi = Math.floor(until / 1000);
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (this.offset(mid * 1000) === was) lo = mid;
      else hi = mid;
    }
    return hi * 1000;
  }

  /**
   * The instant the clock first reads this wall-clock time. An hour that is lived twice (the clocks go back) is read at its first time;
   * a time that is skipped (the clocks go forward) is the instant the clocks jump over it.
   */
  toInstant(wall: number): number {
    if (this.timeZone === 'UTC') return wall;
    const found: number[] = [];
    for (const offset of new Set([this.offset(wall - 2 * DAY), this.offset(wall + 2 * DAY)])) {
      const instant = wall - offset;
      if (instant + this.offset(instant) === wall) found.push(instant);
    }
    if (found.length > 0) return Math.min(...found);
    let lo = wall - 2 * DAY - 15 * 3_600_000; // the clock reads less than `wall` here
    let hi = wall + 2 * DAY + 15 * 3_600_000; // and at least `wall` here
    while (hi - lo > 1) {
      const mid = Math.floor((lo + hi) / 2);
      if (mid + this.offset(mid) >= wall) hi = mid;
      else lo = mid;
    }
    return hi;
  }
}

/** The instant at which the clock in `timeZone` reads this wall-clock time (the first instant after a skipped hour; the first of an hour lived twice). */
export function wallToInstant(wall: number, timeZone: string): number {
  return new ZoneClock(timeZone).toInstant(wall);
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
  // Minutes and hours are kept by the instant they began, so an hour the clocks lived twice is two candles, each an hour long. Days and
  // longer are kept by the date on the wall clock, which is one unbroken stretch of time whatever the clocks do inside it.
  const size = unit === 'minute' ? 60_000 : unit === 'hour' ? 3_600_000 : 0;
  const clock = timeZone === 'UTC' ? null : new ZoneClock(timeZone);
  type Held = Acc & { key: number; label: number; at: number };
  const by = new Map<number, Held>();
  // Where the clock changes by less than an hour, two different readings of the clock can begin at the same instant; the second is kept apart.
  const apart = new Map<string, Held>();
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
    const wall = t + (clock ? clock.offset(t) : 0);
    let key: number;
    let label: number;
    if (size > 0) {
      const into = ((wall % size) + size) % size;
      key = t - into;
      label = wall - into;
    } else {
      label = bucketStart(wall, unit);
      key = label;
    }
    const v = input.volume ? input.volume[i]! : NaN;
    let a = by.get(key);
    if (a && a.label !== label) {
      const name = `${key}|${label}`;
      a = apart.get(name);
      if (!a) {
        a = { open: o, openAt: t, close: c, closeAt: t, high: h, low: l, volume: 0, hasVolume: false, count: 0, key, label, at: t };
        apart.set(name, a);
      }
    } else if (!a) {
      if (by.size + apart.size >= MAX_CANDLES) throw new DataError('limit-groups', `more than ${MAX_CANDLES.toLocaleString('en-US')} candles; choose a larger bucket or filter to a shorter time`);
      a = { open: o, openAt: t, close: c, closeAt: t, high: h, low: l, volume: 0, hasVolume: false, count: 0, key, label, at: t };
      by.set(key, a);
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
  const out = [...by.values(), ...apart.values()]
    .map((a) => {
      const key = a.key;
      let from: number;
      let to: number;
      if (size > 0) {
        // the instants the clock read this hour or minute; if the clock changed part of the way through, the candle starts or stops there
        from = key;
        to = key + size;
        if (clock) {
          from = clock.changeIn(key, a.at) ?? from;
          to = clock.changeIn(a.at, key + size - 1) ?? to;
        }
      } else {
        from = clock ? clock.toInstant(a.label) : a.label;
        to = clock ? clock.toInstant(nextBucket(a.label, unit)) : nextBucket(a.label, unit);
      }
      return { start: a.label, from, to, open: a.open, high: a.high, low: a.low, close: a.close, volume: a.hasVolume ? a.volume : null, count: a.count };
    })
    .sort((p, q) => p.from - q.from || p.to - q.to);
  return { candles: out, timeZone, missing, invalid };
}
