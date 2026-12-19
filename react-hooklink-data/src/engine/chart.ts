// The numbers behind the charts. Each function takes plain arrays and returns what a chart draws, so each can be tested
// without an engine. None of them sorts the rows: a pass over them, with a fixed amount of memory, is enough.
import type { ChartBucket, ChartResult } from '../types';
import { formatScaled } from './decimal';
import { DataError } from './errors';
import { DECIMAL_DIGITS } from './limits';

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
  const span = hi - lo;
  const same = !(hi > lo);
  // Slices are measured by their width, unless that cannot be done: the distance from the lowest x to the highest does not fit in a
  // number (the largest numbers), or a slice is narrower than the smallest number that can be divided by (the smallest numbers).
  // Then each x is placed by how far along the range it is, and a slice's ends are mixes of the lowest and the highest.
  const fast = !same && Number.isFinite(span) && span / count >= 2.2250738585072014e-308;
  const width = fast ? span / count : 1;
  const half = Number.isFinite(span) ? 1 : 0.5;
  const range = half * hi - half * lo;
  const edge = (b: number) => Math.min(hi, Math.max(lo, lo * (1 - b / count) + hi * (b / count)));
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
    let b = fast || same ? Math.floor((x - lo) / width) : Math.floor(((half * x - half * lo) / range) * count);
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
    const from = fast || same ? lo + b * width : edge(b);
    const to = b === count - 1 ? hi : fast || same ? from + width : edge(b + 1);
    if (rowsIn[b] === 0) {
      out.push({ from, to, count: 0, missing: missing[b]!, min: null, max: null });
      const sum = from + to;
      points.push({ x: Number.isFinite(sum) ? sum / 2 : from / 2 + to / 2, y: null, bucket: index });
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
  const asked = Math.max(1, Math.min(MAX_BINS, Math.floor(bins)));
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
  // The edges lie between the lowest and the highest value. Each is worked out as a mix of the two (so no step is too big to hold: the
  // distance from the lowest to the highest overflows for the largest numbers), kept between them, and never the same as the one before:
  // when the numbers are closer together than the bins would be, there are fewer bins.
  const edges: number[] = [lo];
  for (let b = 1; b < asked; b++) {
    const t = b / asked;
    const edge = Math.min(hi, lo * (1 - t) + hi * t);
    if (edge > edges[edges.length - 1]!) edges.push(edge);
  }
  if (hi > edges[edges.length - 1]!) edges.push(hi);
  const count = edges.length - 1;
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
 * values the column can have and the count is exact. `units` are whole numbers (a decimal of scale 2 is its hundredths): numbers, or
 * BigInts for a column that goes past what a double holds exactly; NaN or null where missing. When there are no more possible values
 * between the lowest and the highest than bins, each bin is one value (and every bin, the last too, is half-open). Otherwise bins are
 * `ceil((highest - lowest) / bins)` units wide, so there can be fewer than asked for, and the last is closed. `exact` writes each edge
 * as the text a filter reads (not for dates).
 */
export function gridHistogram(units: ArrayLike<number | bigint | null>, bins: number, scale: number, exact: boolean): Histogram {
  const asked = BigInt(Math.max(1, Math.min(MAX_BINS, Math.floor(bins))));
  let lo: number | bigint | null = null;
  let hi: number | bigint | null = null;
  let missing = 0;
  for (let i = 0; i < units.length; i++) {
    const v = units[i]!;
    if (v === null || v !== v) {
      missing++;
      continue;
    }
    if (lo === null || v < lo) lo = v;
    if (hi === null || v > hi!) hi = v;
  }
  if (lo === null || hi === null) return { edges: [], counts: [], missing, min: null, max: null, ...(exact ? { bounds: [] } : {}) };
  const loN = BigInt(lo);
  const hiN = BigInt(hi);
  const distance = hiN - loN;
  const each = distance + 1n <= asked; // one bin for each value
  const per = each ? 1n : (distance + asked - 1n) / asked;
  const n = each ? Number(distance) + 1 : Number((distance + per - 1n) / per);
  const counts = new Array<number>(n).fill(0);
  const width = Number(per);
  const start = Number(lo);
  const small = distance <= 2n ** 52n;
  for (let i = 0; i < units.length; i++) {
    const v = units[i]!;
    if (v === null || v !== v) continue;
    counts[Math.min(n - 1, small && typeof v === 'number' ? Math.floor((v - start) / width) : Number((BigInt(v) - loN) / per))]!++;
  }
  // the edges: the lowest plus whole widths, then the last, which is the highest (closed) or one past it (every bin half-open)
  const div = 10 ** scale;
  // one past the highest is the end of the last bin, written as a number for a filter: when the column's highest possible value is the
  // highest, that is too many digits to be one, so the last bin is closed and its filter ends at the highest itself
  const half = each && (!exact || hiN + 1n < 10n ** BigInt(DECIMAL_DIGITS));
  const at = (b: number) => (b < n ? loN + BigInt(b) * per : each ? hiN + 1n : hiN);
  return {
    edges: Array.from({ length: n + 1 }, (_, b) => Number(at(b)) / div),
    counts,
    missing,
    min: Number(loN) / div,
    max: Number(hiN) / div,
    ...(exact ? { exact, extent: [formatScaled(loN, scale), formatScaled(hiN, scale)], bounds: Array.from({ length: n + 1 }, (_, b) => formatScaled(b === n && each && !half ? hiN : at(b), scale)) } : {}),
    ...(half ? { lastClosed: false } : {}),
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
  /** `read` answers what the clock is ahead of UTC at an instant; it is the time zone database unless a test gives another clock. */
  constructor(
    readonly timeZone: string,
    private readonly read: (utc: number) => number = (utc) => zoneOffset(utc, timeZone),
  ) {}

  private window(index: number) {
    let w = this.windows.get(index);
    if (w) return w;
    const start = index * WINDOW;
    let known = this.read(start);
    w = { base: known, changes: [] };
    for (let at = start + PROBE; at <= start + WINDOW; at += PROBE) {
      const now = this.read(at);
      if (now === known) continue;
      // the change is in (at - PROBE, at]: the first whole second that reads differently
      let lo = Math.floor((at - PROBE) / 1000);
      let hi = Math.floor(at / 1000);
      while (hi - lo > 1) {
        const mid = Math.floor((lo + hi) / 2);
        if (this.read(mid * 1000) === known) lo = mid;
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

  /** Every instant in `(lo, hi]` at which the clock changes, in order. */
  changesIn(lo: number, hi: number): number[] {
    const out: number[] = [];
    for (let i = Math.floor(lo / WINDOW); i <= Math.floor(hi / WINDOW); i++) for (const [at] of this.window(i).changes) if (at > lo && at <= hi) out.push(at);
    return out;
  }

  /**
   * The stretches of real time in which the clock reads a time in `[from, to)`, as instants, in order. Usually one. Two when the clocks
   * go back across `to`: the clock reads the end of the period, then the start of the next, then the end of the period again.
   * None of them is empty, and they never touch (a stretch that continues is one).
   */
  pieces(from: number, to: number): Array<[number, number]> {
    const start = from - DAY; // the clock is never a day away from UTC
    const end = to + DAY;
    const out: Array<[number, number]> = [];
    let a = start;
    for (const b of [...this.changesIn(start, end), end]) {
      const offset = this.offset(a);
      const s = Math.max(a, from - offset);
      const e = Math.min(b, to - offset);
      if (s < e) {
        const last = out[out.length - 1];
        if (last && last[1] === s) last[1] = e;
        else out.push([s, e]);
      }
      a = b;
    }
    return out;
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
export function candles(input: OhlcInput, unit: Unit, timeZone = 'UTC', zone?: ZoneClock): Omit<Extract<ChartResult, { kind: 'ohlc' }>, 'kind' | 'revision'> {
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
  const clock = timeZone === 'UTC' ? null : (zone ?? new ZoneClock(timeZone));
  type Held = Acc & { key: number; label: number; at: number; from: number; to: number };
  // For days and longer: the stretches of real time that read as each date. A date the clocks go back across the end of is two stretches, so two candles.
  const stretches = new Map<number, Array<[number, number]>>();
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
      if (clock) {
        let own = stretches.get(label);
        if (!own) stretches.set(label, (own = clock.pieces(label, nextBucket(label, unit))));
        // each stretch is told apart by the instant it starts
        key = (own.find((piece) => t >= piece[0] && t < piece[1]) ?? own[0] ?? [label])[0];
      }
    }
    const v = input.volume ? input.volume[i]! : NaN;
    let a = by.get(key);
    if (a && a.label !== label) {
      const name = `${key}|${label}`;
      a = apart.get(name);
      if (!a) {
        a = { open: o, openAt: t, close: c, closeAt: t, high: h, low: l, volume: 0, hasVolume: false, count: 0, key, label, at: t, from: 0, to: 0 };
        apart.set(name, a);
      }
    } else if (!a) {
      if (by.size + apart.size >= MAX_CANDLES) throw new DataError('limit-groups', `more than ${MAX_CANDLES.toLocaleString('en-US')} candles; choose a larger bucket or filter to a shorter time`);
      a = { open: o, openAt: t, close: c, closeAt: t, high: h, low: l, volume: 0, hasVolume: false, count: 0, key, label, at: t, from: 0, to: 0 };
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
      } else if (clock) {
        const own = stretches.get(a.label)!;
        const piece = own.find((p) => p[0] === key) ?? [clock.toInstant(a.label), clock.toInstant(nextBucket(a.label, unit))];
        [from, to] = piece;
      } else {
        from = a.label;
        to = nextBucket(a.label, unit);
      }
      return { start: a.label, from, to, open: a.open, high: a.high, low: a.low, close: a.close, volume: a.hasVolume ? a.volume : null, count: a.count };
    })
    .sort((p, q) => p.from - q.from || p.to - q.to);
  return { candles: out, timeZone, missing, invalid };
}
