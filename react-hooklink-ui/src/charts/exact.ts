import { formatNumber } from './scales';

// The engine gives sums, means, lows and highs as text. A number holds only about sixteen digits of it, so text is written from the text.

const DECIMAL = /^-?(\d*\.)?\d+$/; // ".50" is money too, as the engine reads it

/** The engine's text of a low or high is the cell's own, which may carry spaces or a plus sign. */
export const bare = (text: string | null): string | null => text && text.trim().replace(/^\+/, '');

/** True for plain decimal digits ("-1234.50"): no exponent, separators or symbols. */
export const isDecimal = (text: string): boolean => DECIMAL.test(text);

const places = (text: string): number => text.split('.')[1]?.length ?? 0;
const units = (text: string, scale: number): bigint => BigInt(text.replace('.', '') + '0'.repeat(scale - places(text)));
const written = (value: bigint, scale: number): string => {
  const digits = (value < 0n ? -value : value).toString().padStart(scale + 1, '0');
  const whole = digits.slice(0, digits.length - scale);
  return `${value < 0n ? '-' : ''}${whole}${scale ? `.${digits.slice(digits.length - scale)}` : ''}`;
};

/** The text with thousands separators and at most six decimals, halves rounding away from zero, as `formatNumber` writes a number. */
export function groupExact(text: string, most = 6): string {
  if (!isDecimal(text)) {
    const value = Number(text);
    return Number.isFinite(value) ? formatNumber(value, true) : text;
  }
  const scale = places(text);
  let value = units(text, scale);
  let kept = scale;
  if (scale > most) {
    const divisor = 10n ** BigInt(scale - most);
    const half = divisor / 2n;
    value = (value + (value < 0n ? -half : half)) / divisor;
    kept = most;
  }
  const [whole = '0', fraction = ''] = written(value, kept).split('.');
  const trimmed = fraction.replace(/0+$/, '');
  return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${trimmed ? `.${trimmed}` : ''}`;
}

/** The sum of the texts: exact when all are plain decimals, else a number's. */
export function addExact(list: string[]): string {
  if (!list.every(isDecimal)) return String(list.reduce((sum, text) => sum + Number(text), 0));
  const scale = Math.max(0, ...list.map(places));
  return written(list.reduce((sum, text) => sum + units(text, scale), 0n), scale);
}

export function compareExact(a: string, b: string): number {
  if (!isDecimal(a) || !isDecimal(b)) return Number(a) - Number(b);
  const scale = Math.max(places(a), places(b));
  const x = units(a, scale);
  const y = units(b, scale);
  return x < y ? -1 : x > y ? 1 : 0;
}
