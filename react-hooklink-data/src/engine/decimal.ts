// Exact arithmetic on decimal text, such as money. A value is a scaled integer: "12.50" at scale 2 is 1250.
// While values fit a safe integer they are plain numbers; beyond that they are BigInt. Values beyond 38 digits
// are invalid. Nothing here uses floating point to decide anything.
import { DECIMAL_DIGITS } from './limits';

const SAFE_DIGITS = 15;
const DECIMAL = /^([+-]?)(?:([0-9]+)(?:\.([0-9]+))?|\.([0-9]+))$/;

export const trimSpaces = (text: string) => {
  let a = 0;
  let b = text.length;
  while (a < b && (text.charCodeAt(a) === 32 || text.charCodeAt(a) === 9)) a++;
  while (b > a && (text.charCodeAt(b - 1) === 32 || text.charCodeAt(b - 1) === 9)) b--;
  return a === 0 && b === text.length ? text : text.slice(a, b);
};

/** The scaled BigInt for `text`, or null when it is not a decimal that fits `scale` places and 38 digits. */
export function parseDecimalBig(text: string, scale: number): bigint | null {
  const match = DECIMAL.exec(text);
  if (!match) return null;
  const whole = match[2] ?? '';
  const fraction = match[3] ?? match[4] ?? '';
  if (fraction.length > scale) return null; // more places than the column declares
  if (whole.replace(/^0+/, '').length + scale > DECIMAL_DIGITS) return null;
  const value = BigInt((whole + fraction.padEnd(scale, '0')) || '0');
  return match[1] === '-' ? -value : value;
}

/**
 * The scaled value as a plain number when it is short enough to be exact, `NaN` when it is not a decimal at all
 * or too long for this path (the caller then tries `parseDecimalBig`).
 */
export function parseDecimalFast(text: string, scale: number): number {
  let i = 0;
  let negative = false;
  const first = text.charCodeAt(0);
  if (first === 45 || first === 43) {
    negative = first === 45;
    i = 1;
  }
  let value = 0;
  let digits = 0;
  let places = 0;
  let dot = false;
  for (; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c >= 48 && c <= 57) {
      value = value * 10 + (c - 48);
      digits++;
      if (dot) places++;
    } else if (c === 46 && !dot) dot = true;
    else return NaN;
  }
  if (digits === 0 || (dot && places === 0 && text.charCodeAt(text.length - 1) === 46)) return NaN; // "5." is not a number
  if (places > scale || digits + (scale - places) > SAFE_DIGITS) return NaN;
  value *= 10 ** (scale - places);
  return negative ? -value : value;
}

export interface DecimalSum {
  total: bigint;
  /** How many values were added, how many were empty, and how many were not decimals. */
  count: number;
  missing: number;
  invalid: number;
}

/** An exact sum with a fast path for short values. */
export function sumDecimals(values: Iterable<string>, scale: number): DecimalSum {
  let small = 0;
  let total = 0n;
  let count = 0;
  let missing = 0;
  let invalid = 0;
  for (const raw of values) {
    const text = trimSpaces(raw);
    if (text === '') {
      missing++;
      continue;
    }
    const fast = parseDecimalFast(text, scale);
    if (fast === fast) {
      small += fast;
      if (small > 2 ** 52 || small < -(2 ** 52)) {
        total += BigInt(small);
        small = 0;
      }
      count++;
      continue;
    }
    const exact = parseDecimalBig(text, scale);
    if (exact === null) invalid++;
    else {
      total += exact;
      count++;
    }
  }
  return { total: total + BigInt(small), count, missing, invalid };
}

export type Rounding = 'half-away' | 'half-even';

/** numerator / denominator, rounded to a whole number. Half-away-from-zero by default, as `Intl.NumberFormat` does. */
export function divideRounded(numerator: bigint, denominator: bigint, mode: Rounding = 'half-away'): bigint {
  if (denominator === 0n) throw new RangeError('division by zero');
  const negative = numerator < 0n !== denominator < 0n;
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  let quotient = n / d;
  const twice = (n % d) * 2n;
  if (twice > d || (twice === d && (mode === 'half-away' || quotient % 2n === 1n))) quotient += 1n;
  return negative ? -quotient : quotient;
}

/** The mean of a scaled sum, as a scaled value at `resultScale` places. */
export function meanScaled(total: bigint, count: number, scale: number, resultScale: number, mode: Rounding = 'half-away'): bigint {
  const n = BigInt(count);
  return resultScale >= scale
    ? divideRounded(total * 10n ** BigInt(resultScale - scale), n, mode)
    : divideRounded(total, n * 10n ** BigInt(scale - resultScale), mode);
}

export function formatScaled(value: bigint | number, scale: number): string {
  const big = typeof value === 'bigint' ? value : BigInt(value);
  const negative = big < 0n;
  const digits = (negative ? -big : big).toString().padStart(scale + 1, '0');
  const whole = digits.slice(0, digits.length - scale);
  const fraction = digits.slice(digits.length - scale);
  return `${negative && big !== 0n ? '-' : ''}${whole}${scale ? `.${fraction}` : ''}`;
}
