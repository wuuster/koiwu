import { describe, expect, it } from 'vitest';
import { MemoryBudget } from './budget';
import { dateKey, daysIn, isValidTimeZone, parseDate, wallClockState } from './dates';
import { divideRounded, formatScaled, meanScaled, parseDecimalBig, parseDecimalFast, sumDecimals } from './decimal';
import { DataError, MemoryBudgetError } from './errors';
import { comparator, createBuilder, isPresent, parseKey, resolveSpec, suggestType, valueState, type ColumnData, type ColumnSpec } from './values';
import { pick, rng } from '../test-support/random';

const build = (spec: ColumnSpec | string, values: Array<string | null>, budget?: MemoryBudget): ColumnData => {
  const builder = createBuilder(resolveSpec(spec as ColumnSpec), values.length, budget);
  values.forEach((value, i) => builder.add(i, value));
  return builder.finish();
};
const order = (data: ColumnData, direction: 'asc' | 'desc' = 'asc') => {
  const size = data.keys.length;
  const compare = comparator(data, direction);
  return Array.from({ length: size }, (_, i) => i).sort((a, b) => compare(a, b) || a - b);
};

describe('exact decimals', () => {
  it('give the same answer on the fast path and with BigInt for every value (20,000 random values)', () => {
    const random = rng(7);
    const values: string[] = [];
    for (let n = 0; n < 20000; n++) {
      const sign = random() < 0.3 ? '-' : '';
      const whole = String(Math.floor(random() * 10 ** pick(random, [1, 3, 8, 12, 16]))) + (random() < 0.3 ? String(Math.floor(random() * 1e6)) : '');
      const places = pick(random, [0, 1, 2, 4]);
      const fraction = places ? '.' + String(Math.floor(random() * 10 ** places)).padStart(places, '0') : '';
      values.push(sign + whole + fraction);
    }
    let reference = 0n;
    let fastUsed = 0;
    for (const v of values) {
      const big = parseDecimalBig(v, 4);
      reference += big!;
      const fast = parseDecimalFast(v, 4);
      if (fast === fast) {
        fastUsed++;
        expect(BigInt(fast)).toBe(big);
      }
    }
    expect(fastUsed).toBeGreaterThan(5000);
    expect(sumDecimals(values, 4).total).toBe(reference);
  });

  it('count missing and invalid values, and refuse more places than declared or more than 38 digits', () => {
    const sum = sumDecimals(['1.5', '', 'abc', '1.23456', '1e5', '-', '.5', '99999999999999999999999999999999999999999', ' 2.50 '], 4);
    expect(sum).toMatchObject({ count: 3, missing: 1, invalid: 5 });
    expect(formatScaled(sum.total, 4)).toBe('4.5000');
    expect(parseDecimalBig('1'.repeat(34) + '.9999', 4)).not.toBeNull(); // 38 digits
    expect(parseDecimalBig('1'.repeat(35) + '.9999', 4)).toBeNull(); // 39
    expect(parseDecimalBig('0'.repeat(50) + '1.5', 2)).toBe(150n); // leading zeros do not count
    expect(parseDecimalFast('5.', 2)).toBeNaN();
    expect(parseDecimalFast('+5', 2)).toBe(500);
    expect(parseDecimalFast('', 2)).toBeNaN();
    expect(parseDecimalFast('1.234', 2)).toBeNaN();
    expect(parseDecimalFast('1'.repeat(16), 2)).toBeNaN(); // too long for the fast path: BigInt takes it
    expect(parseDecimalBig('1'.repeat(16), 2)).toBe(BigInt('1'.repeat(16) + '00'));
  });

  it('add up a balance a double cannot hold', () => {
    expect(formatScaled(sumDecimals(['0.1', '0.2'], 2).total, 2)).toBe('0.30');
    expect(0.1 + 0.2).not.toBe(0.3);
    const huge = sumDecimals(['99999999999999999999.9999', '0.0001', '-0.0001'], 4);
    expect(formatScaled(huge.total, 4)).toBe('99999999999999999999.9999');
    // switching to BigInt part way through keeps the total exact
    const many = Array.from({ length: 5000 }, () => '9007199254740.99');
    expect(formatScaled(sumDecimals(many, 2).total, 2)).toBe('45035996273704950.00');
  });

  it('format scaled values, including negatives, zero and no decimals', () => {
    expect(formatScaled(-5n, 2)).toBe('-0.05');
    expect(formatScaled(123456n, 0)).toBe('123456');
    expect(formatScaled(0n, 3)).toBe('0.000');
    expect(formatScaled(-1250, 2)).toBe('-12.50');
  });

  it('divide with half away from zero, or half to even', () => {
    expect(divideRounded(5n, 2n)).toBe(3n);
    expect(divideRounded(-5n, 2n)).toBe(-3n);
    expect(divideRounded(5n, 2n, 'half-even')).toBe(2n);
    expect(divideRounded(7n, 2n, 'half-even')).toBe(4n);
    expect(divideRounded(-7n, 2n, 'half-even')).toBe(-4n);
    expect(divideRounded(7n, 3n)).toBe(2n);
    expect(divideRounded(8n, -3n)).toBe(-3n);
    expect(() => divideRounded(1n, 0n)).toThrow(RangeError);
  });

  it('round a mean to the declared places, as Intl.NumberFormat does', () => {
    // 1.00 + 2.00 + 2.00 = 5.00 over 3 = 1.666666…
    expect(formatScaled(meanScaled(500n, 3, 2, 6), 6)).toBe('1.666667');
    expect(formatScaled(meanScaled(500n, 3, 2, 1), 1)).toBe('1.7');
    expect(formatScaled(meanScaled(-500n, 3, 2, 1), 1)).toBe('-1.7');
    expect(formatScaled(meanScaled(1n, 2, 2, 2), 2)).toBe('0.01'); // 0.005 rounds away from zero
    expect(formatScaled(meanScaled(1n, 2, 2, 2, 'half-even'), 2)).toBe('0.00');
    expect(new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(0.005)).toBe('0.01');
  });
});

describe('dates', () => {
  it('read a date, a timestamp with an offset, and a floating timestamp, and keep them apart', () => {
    expect(parseDate('2026-12-17')).toEqual({ key: Date.UTC(2026, 11, 17), kind: 'date' });
    expect(parseDate('2026-12-17T10:00:00Z')).toEqual({ key: Date.UTC(2026, 11, 17, 10), kind: 'instant' });
    expect(parseDate('2026-12-17T10:00:00+01:00')!.key).toBe(Date.UTC(2026, 11, 17, 9));
    expect(parseDate('2026-12-17T10:00:00-0530')!.key).toBe(Date.UTC(2026, 11, 17, 15, 30));
    expect(parseDate('2026-12-17T10:00:00+02')!.key).toBe(Date.UTC(2026, 11, 17, 8));
    expect(parseDate('2026-12-17T10:00')).toEqual({ key: Date.UTC(2026, 11, 17, 10), kind: 'floating' });
    expect(parseDate('2026-12-17 10:00:05.123456')).toEqual({ key: Date.UTC(2026, 11, 17, 10, 0, 5, 123), kind: 'floating' });
    expect(dateKey('nope')).toBeNaN();
  });

  it('never shift a calendar day, whatever the zone of the machine', () => {
    // the key of a date-only value is that day at midnight UTC; no zone is applied
    expect(new Date(dateKey('2026-03-08')).toISOString()).toBe('2026-03-08T00:00:00.000Z');
    expect(dateKey('2026-03-09') - dateKey('2026-03-08')).toBe(86_400_000);
  });

  it('refuse impossible dates and times', () => {
    for (const bad of ['2026-02-30', '2026-13-01', '2026-00-10', '2026-04-31', '2025-02-29', '2026-12-17T24:00:00', '2026-12-17T12:60', '2026-12-17T12:00:60', '2026-12-17T10:00:00+25:00', '2026-12-17T10:00:00+01:75', '17/12/2026', '2026-12-17T', '']) {
      expect(parseDate(bad), bad).toBeNull();
    }
    expect(parseDate('2024-02-29')).not.toBeNull(); // a leap year
    expect(parseDate('2000-02-29')).not.toBeNull();
    expect(parseDate('1900-02-29')).toBeNull();
    expect(daysIn(2026, 2)).toBe(28);
    expect(daysIn(2028, 2)).toBe(29);
  });

  it('order floating times by their wall clock and find those a clock change skips or repeats', () => {
    const tz = 'America/New_York';
    expect(wallClockState(dateKey('2026-03-08T02:30:00'), tz)).toBe('gap'); // clocks go from 02:00 to 03:00
    expect(wallClockState(dateKey('2026-03-08T01:59:59'), tz)).toBe('ok');
    expect(wallClockState(dateKey('2026-03-08T03:00:00'), tz)).toBe('ok');
    expect(wallClockState(dateKey('2026-11-01T01:30:00'), tz)).toBe('overlap'); // 01:00 to 02:00 happens twice
    expect(wallClockState(dateKey('2026-11-01T02:30:00'), tz)).toBe('ok');
    expect(wallClockState(dateKey('2026-07-01T12:00:00'), tz)).toBe('ok');
    expect(wallClockState(dateKey('2026-03-08T02:30:00'), 'UTC')).toBe('ok');
    expect(isValidTimeZone('Europe/Paris')).toBe(true);
    expect(isValidTimeZone('Not/AZone')).toBe(false);
  });
});

describe('typed columns', () => {
  it('numbers: strict grammar, spaces ignored, and a value that is not one is invalid', () => {
    const data = build('number', ['10.5', ' 2 ', '', '-3.25', '1e2', '0x10', '1,5', '.5', '+7', '5.', 'NaN', 'Infinity', '1e999', null]);
    expect(Array.from(data.keys as Float64Array).map((v) => (v === v ? v : null))).toEqual([10.5, 2, null, -3.25, 100, null, null, 0.5, 7, null, null, null, null, null]);
    expect(data).toMatchObject({ missing: 2, invalid: 6 }); // 0x10, 1,5, 5., NaN, Infinity, 1e999
  });

  it('integers: exact up to the safe range, BigInt beyond, and the whole column moves over together', () => {
    const small = build('integer', ['1', '-2', '0', '007', '1.5', 'x']);
    expect(small.kind).toBe('num');
    expect(Array.from(small.keys as Float64Array).slice(0, 4)).toEqual([1, -2, 0, 7]);
    expect(small).toMatchObject({ invalid: 2 });
    const big = build('integer', ['1', '9007199254740993', '-9007199254740993', '99999999999999999999999999', '', '2']);
    expect(big.kind).toBe('big');
    expect(big.keys).toEqual([1n, 9007199254740993n, -9007199254740993n, 99999999999999999999999999n, null, 2n]);
    expect(order(big)).toEqual([2, 0, 5, 1, 3, 4]);
    // a big value that is within the safe range stays a number
    expect(build('integer', ['9007199254740991', '-9007199254740991']).kind).toBe('num');
    // a digit limit
    expect(createBuilder(resolveSpec('integer'), 1, undefined, 40, 10)).toBeTruthy();
    const limited = createBuilder(resolveSpec('integer'), 2, undefined, 40, 10);
    limited.add(0, '1'.repeat(10));
    limited.add(1, '1'.repeat(12));
    expect(limited.finish()).toMatchObject({ invalid: 1 });
  });

  it('decimals: exact scaled values, sorted exactly, with more places than declared invalid', () => {
    const data = build({ type: 'decimal', scale: 2 }, ['12.50', '12.5', '0.1', '0.10', '-0.05', '1.234', '', '.99', 'abc']);
    expect(data.kind).toBe('num');
    expect(Array.from(data.keys as Float64Array).map((v) => (v === v ? v : null))).toEqual([1250, 1250, 10, 10, -5, null, null, 99, null]);
    expect(data).toMatchObject({ missing: 1, invalid: 2 });
    expect(order(data)).toEqual([4, 2, 3, 7, 0, 1, 5, 6, 8]);
    const wide = build({ type: 'decimal', scale: 4 }, ['12345678901234567890.1234', '12345678901234567890.1233', '1']);
    expect(wide.kind).toBe('big');
    expect(order(wide)).toEqual([2, 1, 0]); // a double could not tell the first two apart
  });

  it('booleans: the words you list, ignoring case, and anything else is invalid', () => {
    const data = build('boolean', ['True', 'FALSE', 'yes', 'no', '1', '0', '', 'maybe', ' true ']);
    expect(Array.from(data.keys as Uint8Array)).toEqual([1, 0, 1, 0, 1, 0, 255, 255, 1]);
    expect(data).toMatchObject({ missing: 1, invalid: 1 });
    const custom = build({ type: 'boolean', trueValues: ['oui'], falseValues: ['non'] }, ['OUI', 'non', 'true']);
    expect(Array.from(custom.keys as Uint8Array)).toEqual([1, 0, 255]);
    expect(order(data, 'desc').slice(0, 5)).toEqual([0, 2, 4, 8, 1]);
  });

  it('dates: calendar days, instants and floating times sort on one line, and clock changes are counted', () => {
    const data = build({ type: 'date', timeZone: 'America/New_York' }, ['2026-12-17', '2026-12-16', '2026-12-17T10:00:00Z', 'nope', '', '2026-03-08T02:30:00', '2026-11-01T01:30:00', '2026-03-08T04:00:00']);
    expect(data).toMatchObject({ missing: 1, invalid: 1, warnings: 2 });
    expect(order(data)).toEqual([5, 7, 6, 1, 0, 2, 3, 4]); // by wall clock, then the invalid and empty ones
    expect(build('date', ['2026-03-08T02:30:00'])).toMatchObject({ warnings: 0 }); // no zone declared, nothing to check
  });

  it('text: kept as written, and empty means missing', () => {
    const data = build('text', ['b', 'a', '', 'B', 'ä', null]);
    expect(data).toMatchObject({ missing: 2, invalid: 0 });
    expect(isPresent(data, 0)).toBe(true);
    expect(isPresent(data, 2)).toBe(false);
    expect(order(data)).toEqual([1, 4, 0, 3, 2, 5]); // locale order: a, ä, b, B; empty last
    const code = comparator(data, 'asc', 'code');
    expect([0, 1, 2, 3, 4].sort(code)).toEqual([3, 1, 0, 4, 2]); // B, a, b, ä by code unit; empty last
    expect(order(data, 'desc')).toEqual([3, 0, 4, 1, 2, 5]); // B, b, ä, a; empty last
  });

  it('numbers inside text sort naturally only when asked', () => {
    const data = build('text', ['item 10', 'item 2', 'item 1']);
    const natural = comparator(data, 'asc', 'natural');
    const plain = comparator(data, 'asc', 'locale');
    expect([0, 1, 2].sort(natural)).toEqual([2, 1, 0]);
    expect([0, 1, 2].sort(plain)).toEqual([2, 0, 1]);
  });

  it('keep missing and invalid values last, whichever way the column is sorted', () => {
    const data = build('number', ['3', '', '1', 'x', '2']);
    expect(order(data, 'asc')).toEqual([2, 4, 0, 1, 3]);
    expect(order(data, 'desc')).toEqual([0, 4, 2, 1, 3]);
    const decimals = build({ type: 'decimal', scale: 1 }, ['3', '', '1']);
    expect(order(decimals, 'desc')).toEqual([0, 2, 1]);
    const ints = build('integer', ['3', '99999999999999999999', '']);
    expect(order(ints, 'desc')).toEqual([1, 0, 2]);
    expect(isPresent(ints, 2)).toBe(false);
    expect(isPresent(build('boolean', ['', 'true']), 0)).toBe(false);
    expect(isPresent(build('number', ['1', '']), 1)).toBe(false);
  });

  it('parse an operand the way the column does, so an exact decimal is compared exactly', () => {
    const decimal = resolveSpec({ type: 'decimal', scale: 2 });
    expect(parseKey(decimal, '12.50')).toBe(1250);
    expect(parseKey(decimal, '12.505')).toBeNull();
    expect(parseKey(resolveSpec({ type: 'decimal', scale: 2 }), '12345678901234567890.12')).toBe(1234567890123456789012n);
    expect(parseKey(resolveSpec('number'), '1e3')).toBe(1000);
    expect(parseKey(resolveSpec('number'), 'x')).toBeNull();
    expect(parseKey(resolveSpec('integer'), '12')).toBe(12);
    expect(parseKey(resolveSpec('integer'), '123456789012345678901')).toBe(123456789012345678901n);
    expect(parseKey(resolveSpec('integer'), '1.5')).toBeNull();
    expect(parseKey(resolveSpec('boolean'), 'YES')).toBe(1);
    expect(parseKey(resolveSpec('boolean'), 'no')).toBe(0);
    expect(parseKey(resolveSpec('boolean'), 'x')).toBeNull();
    expect(parseKey(resolveSpec('date'), '2026-12-17')).toBe(Date.UTC(2026, 11, 17));
    expect(parseKey(resolveSpec('date'), '2026-02-30')).toBeNull();
    expect(parseKey(resolveSpec('text'), ' Ab ')).toBe(' Ab ');
  });

  it('refuse a decimal scale that cannot work', () => {
    expect(() => resolveSpec({ type: 'decimal', scale: -1 })).toThrow(DataError);
    expect(() => resolveSpec({ type: 'decimal', scale: 1.5 })).toThrow(DataError);
    expect(() => resolveSpec({ type: 'decimal', scale: 31 })).toThrow(DataError);
    expect(resolveSpec({ type: 'decimal' }).scale).toBe(2);
  });
});

describe('telling missing from invalid', () => {
  it('knows, row by row, which empty or unusable values are which', () => {
    const data = build('number', ['1', '', 'x', '3', '', 'y']);
    expect(Array.from(data.invalidRows)).toEqual([2, 5]);
    expect(Array.from({ length: 6 }, (_, i) => valueState(data, i))).toEqual(['ok', 'missing', 'invalid', 'ok', 'missing', 'invalid']);
    const text = build('text', ['a', '']);
    expect(valueState(text, 0)).toBe('ok');
    expect(valueState(text, 1)).toBe('missing');
    expect(valueState(build('boolean', ['true', 'maybe', '']), 1)).toBe('invalid');
    expect(valueState(build('date', ['2026-02-30']), 0)).toBe('invalid');
    expect(valueState(build({ type: 'decimal', scale: 1 }, ['1.55']), 0)).toBe('invalid');
  });

  it('charges the list of invalid rows to the budget, and gives it back when dropped', () => {
    const budget = new MemoryBudget(1_000_000);
    const builder = createBuilder(resolveSpec('number'), 100, budget);
    builder.add(0, 'x');
    builder.add(1, 'y');
    builder.discard();
    expect(budget.accounted).toBe(0);
    const kept = createBuilder(resolveSpec('number'), 100, budget);
    kept.add(0, 'x');
    const data = kept.finish();
    expect(data.bytes).toBe(800 + 4);
    expect(budget.accounted).toBe(data.bytes);
  });
});

describe('the memory budget and columns', () => {
  it('reserves a column before it is built, and gives it back when dropped', () => {
    const budget = new MemoryBudget(10_000);
    expect(() => createBuilder(resolveSpec('number'), 2000, budget)).toThrow(MemoryBudgetError); // 16,000 bytes
    expect(budget.accounted).toBe(0);
    const builder = createBuilder(resolveSpec('number'), 1000, budget);
    expect(budget.accounted).toBe(8000);
    builder.discard();
    expect(budget.accounted).toBe(0);
  });

  it('makes a text column’s reservation exact once it is built', () => {
    const budget = new MemoryBudget(1_000_000);
    const data = build('text', ['abc', 'defgh', ''], budget);
    expect(data.bytes).toBe(3 * 8 + (3 * 2 + 24) + (5 * 2 + 24));
    expect(budget.accounted).toBe(data.bytes);
  });

  it('makes room by dropping what a cache offers, before it refuses', () => {
    const budget = new MemoryBudget(1000);
    budget.reserve(800, 'old column');
    const off = budget.onPressure((needed) => {
      budget.release(800);
      return needed;
    });
    budget.reserve(500, 'new column'); // the old one is dropped to fit this
    expect(budget.accounted).toBe(500);
    off();
    expect(() => budget.reserve(800, 'another')).toThrow(/memory budget/);
    expect(budget.peak).toBe(800);
    expect(budget.fits(600)).toBe(false);
    expect(budget.fits(500)).toBe(true);
    expect(() => budget.reserve(-1, 'x')).toThrow(RangeError);
  });

  it('charges a switch to BigInt, then releases the numbers it replaced', () => {
    const budget = new MemoryBudget(10_000_000);
    const data = build('integer', ['1', '99999999999999999999'], budget);
    expect(data.kind).toBe('big');
    expect(budget.accounted).toBe(data.bytes);
    expect(data.bytes).toBe(2 * 16);
  });
});

describe('suggesting a type', () => {
  it('offers a type from the values, and never one that would hide an identifier', () => {
    expect(suggestType(['1', '2', '-3'])).toMatchObject({ type: 'integer' });
    expect(suggestType(['1.5', '2.25', '3'])).toMatchObject({ type: 'decimal', scale: 2 });
    expect(suggestType(['1.5', '2e3'])).toMatchObject({ type: 'number' });
    expect(suggestType(['true', 'False'])).toMatchObject({ type: 'boolean' });
    expect(suggestType(['2026-12-17', '2026-12-18T10:00:00Z'])).toMatchObject({ type: 'date' });
    expect(suggestType(['007', '012'])).toMatchObject({ type: 'text', reason: expect.stringContaining('leading zero') });
    expect(suggestType(['0.5', '1.5'])).toMatchObject({ type: 'decimal' }); // a zero before a point is not a leading zero
    expect(suggestType(['1', 'x'])).toMatchObject({ type: 'text' });
    expect(suggestType(['', '  '])).toMatchObject({ type: 'text', reason: 'empty' });
    expect(suggestType([])).toMatchObject({ type: 'text' });
  });
});
