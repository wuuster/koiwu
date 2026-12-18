/** A straight-line mapping from a range of values to a range of pixels, and back. */
export interface Scale {
  (value: number): number;
  invert(pixel: number): number;
  domain: [number, number];
}

export function linear(d0: number, d1: number, r0: number, r1: number): Scale {
  const span = d1 - d0 || 1;
  const scale = ((v: number) => r0 + ((v - d0) / span) * (r1 - r0)) as Scale;
  scale.invert = (p) => d0 + ((p - r0) / (r1 - r0 || 1)) * span;
  scale.domain = [d0, d1];
  return scale;
}

/** Round tick values covering a range: steps of 1, 2 or 5 times a power of ten. */
export function niceTicks(lo: number, hi: number, target = 5): number[] {
  if (!(hi > lo)) return [lo];
  const raw = (hi - lo) / Math.max(1, target);
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 5, 10].find((m) => m * power >= raw) ?? 10) * power;
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + step * 1e-9; v += step) out.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
  return out;
}

/** A value axis that starts at zero when the data are all of one sign (bars and areas must), and is rounded outward. */
export function niceDomain(lo: number, hi: number, zero: boolean, target = 5): [number, number] {
  if (zero) {
    lo = Math.min(0, lo);
    hi = Math.max(0, hi);
  }
  if (!(hi > lo)) return [lo - 1, hi + 1];
  const ticks = niceTicks(lo, hi, target);
  const step = ticks.length > 1 ? ticks[1]! - ticks[0]! : 1;
  return [Math.floor(lo / step) * step, Math.ceil(hi / step) * step];
}

const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;
const STEPS = [MINUTE, 5 * MINUTE, 15 * MINUTE, 30 * MINUTE, HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY, 2 * DAY, 7 * DAY, 14 * DAY, 30 * DAY, 91 * DAY, 182 * DAY, 365 * DAY, 730 * DAY, 1825 * DAY];

/** Ticks on a time axis (milliseconds), at steps from a minute to years, aligned to the calendar in UTC. */
export function timeTicks(lo: number, hi: number, target = 5): number[] {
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
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) out.push(t);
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
