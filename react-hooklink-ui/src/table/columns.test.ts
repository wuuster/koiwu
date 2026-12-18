import { describe, expect, it } from 'vitest';
import { checkValue, resolveColumns } from './columns';

describe('checkValue', () => {
  it('lets an empty value through for every type', () => {
    for (const type of ['integer', 'number', 'decimal', 'boolean', 'date', 'text'] as const) expect(checkValue({ type }, '  ')).toBeUndefined();
  });
  it('integers', () => {
    expect(checkValue({ type: 'integer' }, '-12')).toBeUndefined();
    expect(checkValue({ type: 'integer' }, '1.5')).toBe('Enter a whole number');
  });
  it('numbers', () => {
    expect(checkValue({ type: 'number' }, '1e3')).toBeUndefined();
    expect(checkValue({ type: 'number' }, 'abc')).toBe('Enter a number');
    expect(checkValue({ type: 'number' }, 'Infinity')).toBe('Enter a number');
  });
  it('decimals use the column scale, and a scale of zero means whole numbers', () => {
    expect(checkValue({ type: 'decimal', scale: 3 }, '1.234')).toBeUndefined();
    expect(checkValue({ type: 'decimal', scale: 3 }, '1.2345')).toBe('Enter a number with at most 3 decimal places');
    expect(checkValue({ type: 'decimal', scale: 0 }, '12')).toBeUndefined();
    expect(checkValue({ type: 'decimal', scale: 0 }, '1.2')).toBe('Enter a whole number');
    expect(checkValue({ type: 'decimal' }, '1.234')).toBe('Enter a number with at most 2 decimal places');
  });
  it('booleans', () => {
    expect(checkValue({ type: 'boolean' }, 'Yes')).toBeUndefined();
    expect(checkValue({ type: 'boolean' }, 'maybe')).toBe('Enter true or false');
  });
  it('dates must exist', () => {
    expect(checkValue({ type: 'date' }, '2026-02-28')).toBeUndefined();
    expect(checkValue({ type: 'date' }, '2026-01-31T10:00:00Z')).toBeUndefined();
    expect(checkValue({ type: 'date' }, '2026-02-30')).toBe('That date does not exist');
    expect(checkValue({ type: 'date' }, 'tomorrow')).toBe('Enter a date like 2026-01-31');
  });
  it('text takes anything', () => {
    expect(checkValue({ type: 'text' }, 'whatever')).toBeUndefined();
  });
});

describe('resolveColumns', () => {
  const columns = ['a', 'b', 'c', 'd'].map((key) => ({ key, name: key, type: 'text' as const, index: 0 })) as never;
  it('puts pinned columns first and drops hidden ones, with widths clamped', () => {
    const shown = resolveColumns(columns, { hidden: ['b'], pinned: ['d'], widths: { a: 5000, c: 10 } }, { c: { header: 'See' } });
    expect(shown.map((c) => c.column.key)).toEqual(['d', 'a', 'c']);
    expect(shown.map((c) => c.width)).toEqual([160, 800, 64]);
    expect(shown.map((c) => c.pin)).toEqual([0, -1, -1]);
    expect(shown[2]!.header).toBe('See');
  });
  it('uses the settings an app gave when no state says otherwise', () => {
    const shown = resolveColumns(columns, {}, { a: { hidden: true }, b: { pinned: true, width: 300 } });
    expect(shown.map((c) => c.column.key)).toEqual(['b', 'c', 'd']);
    expect(shown[0]!.width).toBe(300);
  });
  it('allows at most six pinned', () => {
    const many = Array.from({ length: 8 }, (_, i) => ({ key: `k${i}`, name: `k${i}`, type: 'text' as const, index: i })) as never;
    const shown = resolveColumns(many, { pinned: Array.from({ length: 8 }, (_, i) => `k${i}`) }, {});
    expect(shown.filter((c) => c.pin >= 0)).toHaveLength(6);
  });
});
