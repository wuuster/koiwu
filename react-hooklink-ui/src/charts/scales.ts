/** A straight-line mapping from a range of values to a range of pixels, and back. */
export interface Scale {
  (value: number): number;
  invert(pixel: number): number;
  domain: [number, number];
}

export function linear(d0: number, d1: number, r0: number, r1: number): Scale {
  // Both ends are halved when the distance between them does not fit in a number (-1e308 to 1e308); halving is exact otherwise
  const half = Number.isFinite(d1 - d0) ? 1 : 0.5;
  const span = half * d1 - half * d0 || 1;
  const scale = ((v: number) => r0 + ((half * v - half * d0) / span) * (r1 - r0)) as Scale;
  scale.invert = (p) => (half * d0 + ((p - r0) / (r1 - r0 || 1)) * span) / half;
  scale.domain = [d0, d1];
  return scale;
}

/**
 * Round tick values covering a range: steps of 1, 2 or 5 times a power of ten. Each tick is written as the decimal it stands for
 * (`k` times `m` times ten to a power), so there is no float noise (0.1 + 0.2) and no loop that adds a step to a number too big for the
 * step to change it. When there is no step the numbers can tell apart (huge numbers close together, or a range so wide it overflows),
 * the two ends are the ticks. Numbers that are not finite have none.
 */
export function niceTicks(lo: number, hi: number, target = 5): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [];
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / Math.max(1, target);
  if (!Number.isFinite(raw) || !(raw > 0)) return [lo, hi];
  let exponent = Math.floor(Math.log10(raw));
  const power = 10 ** exponent;
  let m = [1, 2, 5, 10].find((x) => x * power >= raw) ?? 10;
  if (m === 10) {
    m = 1;
    exponent++;
  }
  const step = m * 10 ** exponent;
  const first = Math.ceil(lo / step - 1e-9);
  const last = Math.floor(hi / step + 1e-9);
  // Whole numbers are told apart up to 2^53, and decimals only up to fifteen digits (two sixteen-digit decimals can be the same double);
  // past that a step cannot be told from the next (at 2^53 itself, adding one to the counter changes nothing, and the loop below would never end).
  // More than a hundred ticks is no axis.
  const digits = exponent >= 0 ? 2 ** 53 : 1e15;
  if (!(step > 0) || !Number.isFinite(step) || Math.max(Math.abs(first), Math.abs(last)) * m >= digits || last - first > 100) return [lo, hi];
  const out: number[] = [];
  // the first and last may be a hair outside the range when the step is not exactly representable (the smallest numbers): those are dropped
  const slack = (hi - lo) * 1e-9;
  for (let k = first; k <= last; k++) {
    const tick = Number(`${k * m}e${exponent}`);
    if (tick >= lo - slack && tick <= hi + slack && tick > (out[out.length - 1] ?? -Infinity)) out.push(tick);
  }
  return out;
}

/** A value axis that starts at zero when the data are all of one sign (bars and areas must), and is rounded outward. */
export function niceDomain(lo: number, hi: number, zero: boolean, target = 5): [number, number] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1];
  if (zero) {
    lo = Math.min(0, lo);
    hi = Math.max(0, hi);
  }
  if (!(hi > lo)) return [lo - 1, hi + 1];
  const ticks = niceTicks(lo, hi, target);
  const step = ticks.length > 1 ? ticks[1]! - ticks[0]! : 1;
  if (!(step > 0) || !Number.isFinite(step)) return [lo, hi];
  // Rounding outward can leave the numbers (the biggest double rounded up): the ends stay on them, which is the data's own end there.
  return [Math.max(Math.floor(lo / step) * step, -Number.MAX_VALUE), Math.min(Math.ceil(hi / step) * step, Number.MAX_VALUE)];
}

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const STEPS = [MINUTE, 5 * MINUTE, 15 * MINUTE, 30 * MINUTE, HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 7 * DAY, 14 * DAY, 30 * DAY, 91 * DAY, 182 * DAY, 365 * DAY, 730 * DAY, 1825 * DAY];

/** Ticks on a time axis (milliseconds), at steps from a minute to years, aligned to the calendar in UTC. */
export function timeTicks(lo: number, hi: number, target = 5): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [];
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / Math.max(1, target);
  const step = STEPS.find((s) => s >= raw) ?? STEPS[STEPS.length - 1]!;
  const out: number[] = [];
  if (step >= 30 * DAY) {
    const months = step >= 365 * DAY ? Math.round(step / (365 * DAY)) * 12 : Math.round(step / (30 * DAY)) * (step >= 91 * DAY ? 1 : 1);
    const start = new Date(lo);
    let y = start.getUTCFullYear();
    let m = step >= 365 * DAY ? 0 : Math.floor(start.getUTCMonth() / months) * months;
    for (let guard = 0; guard < 200; guard++) {
      const t = Date.UTC(y, m, 1);
      if (t > hi) break;
      if (t >= lo) out.push(t);
      m += months;
      y += Math.floor(m / 12);
      m %= 12;
    }
    return out;
  }
  // stops when a step no longer changes the number (a range too far from zero for it): there the loop would never end
  for (let t = Math.ceil(lo / step) * step; t <= hi && !(t <= out[out.length - 1]!); t += step) out.push(t);
  return out;
}

const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 });
const plain = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 });

/** A number as short as is still exact enough for an axis (1.2K, 3M); `exact` gives it in full for a tooltip or table. */
export function formatNumber(value: number, exact = false): string {
  if (!Number.isFinite(value)) return '';
  return exact || Math.abs(value) < 10_000 ? plain.format(value) : compact.format(value);
}

const dateFormats = new Map<string, Intl.DateTimeFormat>();
function dateFormat(kind: 'year' | 'month' | 'day' | 'minute' | 'second'): Intl.DateTimeFormat {
  let f = dateFormats.get(kind);
  if (!f) {
    const options: Record<typeof kind, Intl.DateTimeFormatOptions> = {
      year: { year: 'numeric' },
      month: { year: 'numeric', month: 'short' },
      day: { year: 'numeric', month: 'short', day: 'numeric' },
      minute: { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
      second: { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' },
    };
    f = new Intl.DateTimeFormat('en-US', { ...options[kind], timeZone: 'UTC' });
    dateFormats.set(kind, f);
  }
  return f;
}

/** A time (milliseconds, read as UTC) for an axis, as fine as the span of the axis needs. */
export function formatTime(ms: number, span: number, exact = false): string {
  if (!Number.isFinite(ms)) return '';
  if (exact) return dateFormat(span < DAY * 2 ? 'minute' : 'day').format(ms);
  if (span >= 3 * 365 * DAY) return dateFormat('year').format(ms);
  if (span >= 120 * DAY) return dateFormat('month').format(ms);
  if (span >= 2 * DAY) return new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(ms);
  return new Intl.DateTimeFormat('en-US', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' }).format(ms);
}

/** The ISO text for a time, to put into a filter on a date column. */
export const timeText = (ms: number): string => new Date(ms).toISOString().replace(/\.000Z$/, 'Z').replace(/T00:00:00Z$/, '');

/** A value for a bar's label or axis end: shortened with an ellipsis when it would not fit in `max` characters. */
export const clip = (text: string, max: number): string => (text.length > max ? `${text.slice(0, Math.max(1, max - 1))}…` : text);

/** The path of a line through points, lifting the pen at every gap (a null y). */
export function linePath(points: Array<{ x: number; y: number | null }>, sx: (v: number) => number, sy: (v: number) => number): string {
  let d = '';
  let pen = false;
  for (const p of points) {
    if (p.y === null) {
      pen = false;
      continue;
    }
    d += `${pen ? 'L' : 'M'}${round(sx(p.x))} ${round(sy(p.y))}`;
    pen = true;
  }
  return d;
}

/** The path of the area under a line down to `base`, one closed shape for each run between gaps. */
export function areaPath(points: Array<{ x: number; y: number | null }>, sx: (v: number) => number, sy: (v: number) => number, base: number): string {
  let d = '';
  let run: Array<{ x: number; y: number }> = [];
  const flush = () => {
    if (run.length === 0) return;
    d += `M${round(sx(run[0]!.x))} ${round(base)}` + run.map((p) => `L${round(sx(p.x))} ${round(sy(p.y))}`).join('') + `L${round(sx(run[run.length - 1]!.x))} ${round(base)}Z`;
    run = [];
  };
  for (const p of points) {
    if (p.y === null) flush();
    else run.push({ x: p.x, y: p.y });
  }
  flush();
  return d;
}

const round = (v: number) => Math.round(v * 100) / 100;

/** The path of one slice of a ring, from angle a0 to a1 (radians, 0 at the top, clockwise). */
export function arcPath(cx: number, cy: number, outer: number, inner: number, a0: number, a1: number): string {
  const full = a1 - a0 >= Math.PI * 2 - 1e-6;
  const end = full ? a0 + Math.PI * 2 - 1e-4 : a1;
  const p = (r: number, a: number) => `${round(cx + r * Math.sin(a))} ${round(cy - r * Math.cos(a))}`;
  const large = end - a0 > Math.PI ? 1 : 0;
  return `M${p(outer, a0)}A${outer} ${outer} 0 ${large} 1 ${p(outer, end)}L${p(inner, end)}A${inner} ${inner} 0 ${large} 0 ${p(inner, a0)}Z`;
}
