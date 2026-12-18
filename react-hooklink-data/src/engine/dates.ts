// Dates, as the plan's rules say. A date-only value is a calendar day with no zone and is never shifted.
// A timestamp with an offset or Z is an instant. A timestamp without one is floating: kept as written and
// ordered by its wall-clock reading, never converted. Impossible dates are invalid.
//
// Every kind becomes a number for ordering: milliseconds as if the written fields were UTC for dates and
// floating times, and true UTC milliseconds for instants.

const DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?(Z|[+-]\d{2}(?::?\d{2})?)?)?$/;

export type DateKind = 'date' | 'instant' | 'floating';

const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const daysIn = (y: number, m: number) => (m === 2 && isLeap(y) ? 29 : DAYS[m - 1]!);

export interface ParsedDate {
  key: number;
  kind: DateKind;
}

/** The ordering key and kind, or null when this is not a valid date or time. */
export function parseDate(text: string): ParsedDate | null {
  const match = DATE.exec(text);
  if (!match) return null;
  const y = Number(match[1]);
  const mo = Number(match[2]);
  const d = Number(match[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysIn(y, mo)) return null;
  if (match[4] === undefined) return { key: Date.UTC(y, mo - 1, d), kind: 'date' };
  const h = Number(match[4]);
  const mi = Number(match[5]);
  const s = match[6] === undefined ? 0 : Number(match[6]);
  if (h > 23 || mi > 59 || s > 59) return null;
  const ms = match[7] === undefined ? 0 : Number(match[7].slice(0, 3).padEnd(3, '0'));
  const wall = Date.UTC(y, mo - 1, d, h, mi, s, ms);
  const zone = match[8];
  if (zone === undefined) return { key: wall, kind: 'floating' };
  if (zone === 'Z') return { key: wall, kind: 'instant' };
  const sign = zone[0] === '-' ? -1 : 1;
  const digits = zone.slice(1).replace(':', '');
  const oh = Number(digits.slice(0, 2));
  const om = digits.length > 2 ? Number(digits.slice(2)) : 0;
  if (oh > 23 || om > 59) return null;
  return { key: wall - sign * (oh * 60 + om) * 60_000, kind: 'instant' };
}

export const dateKey = (text: string): number => parseDate(text)?.key ?? NaN;

const formatters = new Map<string, Intl.DateTimeFormat>();
function offsetAt(utc: number, timeZone: string): number {
  let format = formatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    formatters.set(timeZone, format);
  }
  const part = Object.fromEntries(format.formatToParts(new Date(utc)).map((p) => [p.type, p.value]));
  const local = Date.UTC(Number(part['year']), Number(part['month']) - 1, Number(part['day']), Number(part['hour']), Number(part['minute']), Number(part['second']));
  return local - Math.floor(utc / 1000) * 1000;
}

/**
 * Whether a wall-clock reading (a floating key) exists in a zone: `gap` for a time skipped when clocks go
 * forward, `overlap` for a time that happens twice when they go back.
 */
export function wallClockState(wall: number, timeZone: string): 'ok' | 'gap' | 'overlap' {
  const DAY = 86_400_000;
  const early = wall - offsetAt(wall - DAY, timeZone);
  const late = wall - offsetAt(wall + DAY, timeZone);
  const earlyOk = early + offsetAt(early, timeZone) === wall;
  const lateOk = late + offsetAt(late, timeZone) === wall;
  if (earlyOk && lateOk) return early === late ? 'ok' : 'overlap';
  return earlyOk || lateOk ? 'ok' : 'gap';
}

export function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}
