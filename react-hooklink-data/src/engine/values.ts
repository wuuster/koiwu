// Turning text into something that can be sorted, filtered and summed, for a column whose type was declared
// (or accepted). The source text is never changed: these are keys kept beside it.
import type { MemoryBudget } from './budget';
import { parseDecimalBig, parseDecimalFast, trimSpaces } from './decimal';
import { parseDate, wallClockState } from './dates';
import { NumberList } from './bytes';
import { DataError, MemoryBudgetError } from './errors';
import { DECIMAL_DIGITS } from './limits';

export type ColumnType = 'text' | 'number' | 'integer' | 'decimal' | 'boolean' | 'date';

export interface ColumnSpec {
  type?: ColumnType;
  /**
   * Decimal places of a `decimal` column. Values with more places are invalid. When left out, the most places in the first rows
   * (`sampleRows`), never fewer than 2 and never more than 20, which leaves room for 18 whole digits in later rows.
   */
  scale?: number;
  /** For dates without an offset: flag times that do not exist (clocks going forward) or happen twice. */
  timeZone?: string;
  /** Text that means true or false in a `boolean` column, ignoring case. Default: true/yes/1 and false/no/0. */
  trueValues?: string[];
  falseValues?: string[];
}

export interface ResolvedSpec {
  type: ColumnType;
  scale: number;
  /** No scale was given, so a decimal column takes it from its first rows (2 until then). */
  scaleFromData?: true;
  timeZone?: string;
  trueSet: Set<string>;
  falseSet: Set<string>;
}

export function resolveSpec(spec?: ColumnSpec | ColumnType): ResolvedSpec {
  const given: ColumnSpec = typeof spec === 'string' ? { type: spec } : (spec ?? {});
  const scale = given.scale ?? 2;
  if (!Number.isInteger(scale) || scale < 0 || scale > 30) throw new DataError('invalid-query', `a decimal scale must be a whole number from 0 to 30, not ${scale}`);
  return {
    type: given.type ?? 'text',
    scale,
    ...(given.scale === undefined ? { scaleFromData: true as const } : {}),
    ...(given.timeZone ? { timeZone: given.timeZone } : {}),
    trueSet: new Set((given.trueValues ?? ['true', 'yes', '1']).map((v) => v.toLowerCase())),
    falseSet: new Set((given.falseValues ?? ['false', 'no', '0']).map((v) => v.toLowerCase())),
  };
}

// One whole-string grammar, never Number() or parseFloat() on their own.
const NUMBER = /^[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/;
const INTEGER = /^[+-]?[0-9]+$/;
const MISSING_BOOL = 255;

export interface DataStats {
  /** Values that were empty, and values that were present but not valid for the type. */
  missing: number;
  invalid: number;
  /** Floating times that fall in a clock change, when a time zone was declared. */
  warnings: number;
  /** Bytes charged to the memory budget. */
  bytes: number;
}
export type ColumnData = DataStats & {
  /** Rows (ascending) whose text was present but not valid for the type. Empty for text columns. */
  invalidRows: Uint32Array;
} &
  (
    | { kind: 'text'; keys: string[] }
    | { kind: 'num'; keys: Float64Array }
    | { kind: 'big'; keys: Array<bigint | null> }
    | { kind: 'bool'; keys: Uint8Array }
  );

export interface Builder {
  /** `text` is `null` when the record has no such field. */
  add(record: number, text: string | null): void;
  finish(): ColumnData;
  discard(): void;
}

const TEXT_ENTRY_BYTES = 24;

/**
 * Collects the keys of one column. The arrays are reserved from the budget before they are allocated; text is
 * reserved from an estimate (`textBytesPerRow`) and made exact when the column is finished.
 * For search, the caller checks the estimate fits first. Charge any excess as it
 * arrives so a late, long record cannot exhaust memory or evict other columns.
 */
export function createBuilder(spec: ResolvedSpec, size: number, budget: MemoryBudget | undefined, textBytesPerRow = 40, maxDigits = 1000, spareOnly = false): Builder {
  let missing = 0;
  let warnings = 0;
  let reserved = 0;
  let bad: NumberList<Uint32Array> | null = null;
  const invalid = (record: number) => (bad ??= new NumberList(Uint32Array, budget, 'the list of invalid values', 64)).push(record);
  const badRows = () => {
    const rows = bad ? bad.finish() : new Uint32Array(0);
    bad = null;
    return rows;
  };
  const dropBad = () => {
    bad?.discard();
    bad = null;
  };
  const reserve = (bytes: number, what: string) => {
    budget?.reserve(bytes, what);
    reserved += bytes;
  };
  const settle = (actual: number) => {
    if (actual > reserved) reserve(actual - reserved, 'a column');
    else if (actual < reserved) {
      budget?.release(reserved - actual);
      reserved = actual;
    }
  };

  if (spec.type === 'text') {
    reserve(size * 8 + size * textBytesPerRow, 'a text column');
    const keys = new Array<string>(size).fill('');
    let used = size * 8;
    return {
      add(record, text) {
        if (text === null || text === '') {
          missing++;
          return;
        }
        keys[record] = text;
        used += text.length * 2 + TEXT_ENTRY_BYTES;
        if (spareOnly && used > reserved) {
          if (!budget!.fits(used - reserved)) throw new MemoryBudgetError('search');
          settle(used);
        }
      },
      finish() {
        settle(used);
        return { kind: 'text', keys, missing, invalid: 0, invalidRows: new Uint32Array(0), warnings, bytes: reserved };
      },
      discard() {
        budget?.release(reserved);
        reserved = 0;
      },
    };
  }

  if (spec.type === 'boolean') {
    reserve(size, 'a column');
    const keys = new Uint8Array(size).fill(MISSING_BOOL);
    return {
      add(record, text) {
        const token = text === null ? '' : trimSpaces(text).toLowerCase();
        if (token === '') missing++;
        else if (spec.trueSet.has(token)) keys[record] = 1;
        else if (spec.falseSet.has(token)) keys[record] = 0;
        else invalid(record);
      },
      finish() {
        const invalidRows = badRows();
        return { kind: 'bool', keys, missing, invalid: invalidRows.length, invalidRows, warnings, bytes: reserved + invalidRows.byteLength };
      },
      discard() {
        budget?.release(reserved);
        reserved = 0;
        dropBad();
      },
    };
  }

  // Everything else is a number per row, with NaN for a value that is missing or not valid. Whole numbers and
  // decimals that do not fit exactly move to BigInt, for the whole column, the first time one does not.
  reserve(size * 8, 'a column');
  let nums: Float64Array | null = new Float64Array(size).fill(NaN);
  let bigs: Array<bigint | null> | null = null;
  const toBig = () => {
    // The numbers and the bigint array exist together while the array is made, so reserve the second now.
    reserve(size * 16, 'a column of large numbers');
    const list = new Array<bigint | null>(size).fill(null);
    for (let i = 0; i < size; i++) {
      const v = nums![i]!;
      if (v === v) list[i] = BigInt(v);
    }
    bigs = list;
    nums = null;
    budget?.release(size * 8);
    reserved -= size * 8;
  };
  const store = (record: number, fast: number, slow: () => bigint | null) => {
    if (bigs === null && fast === fast) {
      nums![record] = fast;
      return;
    }
    const value = fast === fast ? BigInt(fast) : slow();
    if (value === null) {
      invalid(record);
      return;
    }
    if (bigs === null) {
      if (value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= -BigInt(Number.MAX_SAFE_INTEGER)) {
        nums![record] = Number(value);
        return;
      }
      toBig();
    }
    bigs![record] = value;
  };

  const finish = (): ColumnData => {
    const invalidRows = badRows();
    const common = { missing, invalid: invalidRows.length, invalidRows, warnings, bytes: reserved + invalidRows.byteLength };
    return bigs ? { kind: 'big', keys: bigs, ...common } : { kind: 'num', keys: nums!, ...common };
  };
  const discard = () => {
    budget?.release(reserved);
    reserved = 0;
    dropBad();
  };

  if (spec.type === 'number') {
    return {
      add(record, raw) {
        const text = raw === null ? '' : trimSpaces(raw);
        if (text === '') missing++;
        else if (text.length <= maxDigits + 2 && NUMBER.test(text) && Number.isFinite(Number(text))) nums![record] = Number(text);
        else invalid(record);
      },
      finish,
      discard,
    };
  }

  if (spec.type === 'integer') {
    return {
      add(record, raw) {
        const text = raw === null ? '' : trimSpaces(raw);
        if (text === '') missing++;
        else if (!INTEGER.test(text) || text.length > maxDigits + 1) invalid(record);
        else if (text.length <= 15) store(record, Number(text), () => null);
        else store(record, NaN, () => BigInt(text));
      },
      finish,
      discard,
    };
  }

  if (spec.type === 'decimal') {
    const { scale } = spec;
    return {
      add(record, raw) {
        const text = raw === null ? '' : trimSpaces(raw);
        if (text === '') missing++;
        else store(record, parseDecimalFast(text, scale), () => parseDecimalBig(text, scale));
      },
      finish,
      discard,
    };
  }

  // date
  return {
    add(record, raw) {
      const text = raw === null ? '' : trimSpaces(raw);
      if (text === '') {
        missing++;
        return;
      }
      const parsed = parseDate(text);
      if (!parsed) {
        invalid(record);
        return;
      }
      nums![record] = parsed.key;
      if (parsed.kind === 'floating' && spec.timeZone && wallClockState(parsed.key, spec.timeZone) !== 'ok') warnings++;
    },
    finish,
    discard,
  };
}

/** Parses one value (a filter operand, say) the way a column of this type would. `null` when it is not valid. */
export function parseKey(spec: ResolvedSpec, text: string): number | bigint | string | null {
  const t = trimSpaces(text);
  switch (spec.type) {
    case 'text':
      return text;
    case 'number':
      return NUMBER.test(t) && Number.isFinite(Number(t)) ? Number(t) : null;
    case 'integer':
      return INTEGER.test(t) ? (t.length <= 15 ? Number(t) : normalise(BigInt(t))) : null;
    case 'decimal': {
      const fast = parseDecimalFast(t, spec.scale);
      if (fast === fast) return fast;
      const big = parseDecimalBig(t, spec.scale);
      return big === null ? null : normalise(big);
    }
    case 'boolean': {
      const token = t.toLowerCase();
      return spec.trueSet.has(token) ? 1 : spec.falseSet.has(token) ? 0 : null;
    }
    case 'date':
      return parseDate(t)?.key ?? null;
  }
}
const normalise = (value: bigint): number | bigint => (value <= BigInt(Number.MAX_SAFE_INTEGER) && value >= -BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : value);

export type Collation = 'locale' | 'code' | 'natural';
export type Direction = 'asc' | 'desc';
const collators = new Map<string, Intl.Collator>();
export function collator(kind: Collation) {
  let c = collators.get(kind);
  if (!c) {
    c = new Intl.Collator(undefined, { numeric: kind === 'natural' });
    collators.set(kind, c);
  }
  return c;
}

/** The most distinct texts that are put in order at once, which holds the worker for some tens of milliseconds. */
const MAX_RANKED = 50_000;

/**
 * The place of each row's text among the distinct ones (-1 where there is none; `places` is how many there can be), so a
 * sort asks the collator about each text once rather than about each pair of rows. Only `rows` are ranked when given.
 * Null when there are too many texts to do at once.
 */
export function ranksOf(keys: readonly string[], collation: Collation, rows?: Uint32Array): { ranks: Int32Array; places: number } | null {
  const compare = collator(collation).compare;
  const ids = new Map<string, number>();
  const ranks = new Int32Array(keys.length);
  const count = rows ? rows.length : keys.length;
  for (let i = 0; i < count; i++) {
    const row = rows ? rows[i]! : i;
    let id = ids.get(keys[row]!);
    if (id === undefined) {
      if (ids.size === MAX_RANKED) return null;
      ids.set(keys[row]!, (id = ids.size));
    }
    ranks[row] = id;
  }
  const texts = [...ids.keys()].sort(compare);
  const place = new Int32Array(ids.size);
  let at = 0;
  for (let k = 0; k < texts.length; k++) {
    if (k > 0 && compare(texts[k - 1]!, texts[k]!) !== 0) at++; // texts the collator holds equal keep the order of the file
    place[ids.get(texts[k]!)!] = texts[k] === '' ? -1 : at;
  }
  for (let i = 0; i < count; i++) {
    const row = rows ? rows[i]! : i;
    ranks[row] = place[ranks[row]!]!;
  }
  return { ranks, places: at + 1 };
}

/** Compares two record numbers by this column. Missing and invalid values come last in either direction. `rows`: the only ones that will be compared. */
export function comparator(data: ColumnData, direction: Direction = 'asc', collation: Collation = 'locale', rows?: Uint32Array): (a: number, b: number) => number {
  const sign = direction === 'desc' ? -1 : 1;
  switch (data.kind) {
    case 'num': {
      const keys = data.keys;
      return (a, b) => {
        const x = keys[a]!;
        const y = keys[b]!;
        const xn = x !== x;
        const yn = y !== y;
        if (xn || yn) return xn && yn ? 0 : xn ? 1 : -1;
        return x < y ? -sign : x > y ? sign : 0;
      };
    }
    case 'big': {
      const keys = data.keys;
      return (a, b) => {
        const x = keys[a]!;
        const y = keys[b]!;
        if (x === null || y === null) return x === null && y === null ? 0 : x === null ? 1 : -1;
        return x < y ? -sign : x > y ? sign : 0;
      };
    }
    case 'bool': {
      const keys = data.keys;
      return (a, b) => {
        const x = keys[a]!;
        const y = keys[b]!;
        const xn = x === MISSING_BOOL;
        const yn = y === MISSING_BOOL;
        if (xn || yn) return xn && yn ? 0 : xn ? 1 : -1;
        return x < y ? -sign : x > y ? sign : 0;
      };
    }
    case 'text': {
      const keys = data.keys;
      if (collation === 'code') {
        return (a, b) => {
          const x = keys[a]!;
          const y = keys[b]!;
          if (x === '' || y === '') return x === y ? 0 : x === '' ? 1 : -1;
          return x < y ? -sign : x > y ? sign : 0;
        };
      }
      const compare = collator(collation).compare;
      const ranks = ranksOf(keys, collation, rows)?.ranks;
      if (ranks) {
        return (a, b) => {
          const x = ranks[a]!;
          const y = ranks[b]!;
          if (x < 0 || y < 0) return x === y ? 0 : x < 0 ? 1 : -1;
          return x < y ? -sign : x > y ? sign : 0;
        };
      }
      return (a, b) => {
        const x = keys[a]!;
        const y = keys[b]!;
        if (x === '' || y === '') return x === y ? 0 : x === '' ? 1 : -1;
        return sign * compare(x, y);
      };
    }
  }
}

/** Whether the record has a usable value in this column. */
export function isPresent(data: ColumnData, record: number): boolean {
  switch (data.kind) {
    case 'num':
      return data.keys[record]! === data.keys[record]!;
    case 'big':
      return data.keys[record] !== null;
    case 'bool':
      return data.keys[record] !== MISSING_BOOL;
    case 'text':
      return data.keys[record] !== '';
  }
}

export type ValueState = 'ok' | 'missing' | 'invalid';

/** Whether a row has a usable value, no value, or a value that is not valid for the type. */
export function valueState(data: ColumnData, record: number): ValueState {
  if (isPresent(data, record)) return 'ok';
  const rows = data.invalidRows;
  let lo = 0;
  let hi = rows.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const at = rows[mid]!;
    if (at === record) return 'invalid';
    if (at < record) lo = mid + 1;
    else hi = mid - 1;
  }
  return 'missing';
}

export interface Suggestion {
  type: ColumnType;
  /** For decimals: the most places seen. */
  scale?: number;
  reason: string;
}

/** Most places a scale taken from the data can have. A decimal holds 38 digits, so this leaves 18 whole digits (a 64-bit integer) for rows not yet seen. */
export const INFERRED_MAX_SCALE = 20;

/**
 * The scale a decimal column can take from its first rows: the most places among the values (`12.3456` has 4), but never so many
 * that a value with a long whole part stops fitting in 38 digits, and at most `INFERRED_MAX_SCALE`. Never below `floor`, since values
 * that fit at the floor must still fit. `complete` is false when that is fewer places than some value has, so no scale taken
 * from these rows makes every one of them valid. A value whose whole part is too long for 38 digits even at `floor` is invalid
 * whatever the scale, so it does not count against the places the others get.
 */
export function fittingScale(samples: readonly string[], floor = 0): { scale: number; complete: boolean } {
  let places = 0;
  let whole = 0;
  let tooLong = false;
  for (const sample of samples) {
    const v = trimSpaces(sample);
    const m = /^[+-]?([0-9]*)(?:\.([0-9]+))?$/.exec(v);
    if (!m || (m[1] === '' && m[2] === undefined)) continue;
    const digits = m[1]!.replace(/^0+/, '').length;
    if (digits > DECIMAL_DIGITS - floor) {
      tooLong = true;
      continue;
    }
    whole = Math.max(whole, digits);
    places = Math.max(places, m[2]?.length ?? 0);
  }
  const scale = Math.max(floor, Math.min(places, INFERRED_MAX_SCALE, DECIMAL_DIGITS - whole));
  return { scale, complete: !tooLong && scale >= places };
}

/**
 * A guess at what a column holds, from some of its values. It is only ever offered, never applied.
 * Whole numbers with a leading zero (`007`, `01234`) are suggested as text: they are identifiers, not quantities.
 * `scale` is a decimal column's own scale: values it already holds are not offered as floating point, even past `INFERRED_MAX_SCALE`.
 */
export function suggestType(samples: readonly string[], scale = 0): Suggestion {
  const values = samples.map(trimSpaces).filter((v) => v !== '');
  if (values.length === 0) return { type: 'text', reason: 'empty' };
  const all = (test: (v: string) => boolean) => values.every(test);
  if (all((v) => /^(true|false)$/i.test(v))) return { type: 'boolean', reason: 'every value is true or false' };
  if (all((v) => INTEGER.test(v) || NUMBER.test(v)) && values.some((v) => /^[+-]?0[0-9]/.test(v))) return { type: 'text', reason: 'numbers with a leading zero are usually identifiers' };
  if (all((v) => INTEGER.test(v))) return { type: 'integer', reason: 'every value is a whole number' };
  if (all((v) => /^[+-]?(?:[0-9]+\.[0-9]+|\.[0-9]+)$/.test(v) || INTEGER.test(v))) {
    const places = Math.max(...values.map((v) => v.split('.')[1]?.length ?? 0));
    // A decimal holds few places beside a long whole part; values beyond what a scale can hold are better read as numbers.
    if (fittingScale(values, scale).complete) return { type: 'decimal', scale: places, reason: `every value is a decimal with up to ${places} places` };
  }
  if (all((v) => NUMBER.test(v))) return { type: 'number', reason: 'every value is a number' };
  if (all((v) => parseDate(v) !== null)) return { type: 'date', reason: 'every value is an ISO date or time' };
  return { type: 'text', reason: 'mixed text' };
}

/**
 * The key one cell would have in a column of this type: a number or BigInt, `'missing'` for empty text, or
 * `'invalid'`. Text columns have no keys of this kind. Used to keep a built column current after an edit.
 */
export function cellKey(spec: ResolvedSpec, raw: string): number | bigint | 'missing' | 'invalid' {
  const text = trimSpaces(raw);
  if (text === '') return 'missing';
  const key = parseKey(spec, text);
  return key === null || typeof key === 'string' ? 'invalid' : key;
}

/** Updates one row of a built column in place. Returns false when the column has to be built again instead. */
export function patchColumn(data: ColumnData, spec: ResolvedSpec, row: number, text: string): boolean {
  if (data.kind === 'text') {
    (data.keys as string[])[row] = text;
    return true;
  }
  if (valueState(data, row) === 'invalid') return false; // the list of invalid rows would change
  const key = cellKey(spec, text);
  if (key === 'invalid') return false;
  switch (data.kind) {
    case 'num': {
      if (key === 'missing') data.keys[row] = NaN;
      else if (typeof key === 'bigint') return false;
      else data.keys[row] = key;
      return true;
    }
    case 'big':
      data.keys[row] = key === 'missing' ? null : BigInt(key);
      return true;
    case 'bool':
      data.keys[row] = key === 'missing' ? MISSING_BOOL : Number(key);
      return true;
  }
}
