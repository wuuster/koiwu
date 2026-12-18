// Turning a filter into a test on one row of a built column, and testing many rows in slices.
import type { MemoryBudget } from './budget';
import { NumberList, Slicer } from './bytes';
import { DataError } from './errors';
import { isPresent, parseKey, valueState, type ColumnData, type ResolvedSpec } from './values';
import type { Filter } from '../types';

export type Test = (row: number) => boolean;

const compare = (a: number | bigint, b: number | bigint) => (a < b ? -1 : a > b ? 1 : 0);

function needKey(spec: ResolvedSpec, text: string | undefined, filter: Filter, what: string) {
  if (text === undefined) throw new DataError('invalid-query', `the ${filter.op} filter on "${filter.column}" needs ${what}`, { column: filter.column });
  const key = parseKey(spec, text);
  if (key === null) throw new DataError('invalid-query', `"${text}" is not a valid ${spec.type} value for "${filter.column}"`, { column: filter.column });
  return key;
}

/** Builds the test for one filter against one column's data. Throws `invalid-query` when it cannot apply. */
export function compileFilter(filter: Filter, data: ColumnData, spec: ResolvedSpec): Test {
  const test = positive(filter, data, spec);
  return filter.not ? (row) => !test(row) : test;
}

function positive(filter: Filter, data: ColumnData, spec: ResolvedSpec): Test {
  const { op } = filter;
  if (op === 'isPresent') return (row) => isPresent(data, row);
  if (op === 'isMissing') return (row) => valueState(data, row) === 'missing';
  if (op === 'isInvalid') return (row) => valueState(data, row) === 'invalid';

  if (data.kind === 'text') {
    const keys = data.keys;
    const exact = filter.caseSensitive === true;
    const fold = (s: string) => (exact ? s : s.toLowerCase());
    switch (op) {
      case 'contains':
      case 'startsWith':
      case 'endsWith':
      case 'equals':
      case 'eq': {
        if (filter.value === undefined) throw new DataError('invalid-query', `the ${op} filter on "${filter.column}" needs a value`, { column: filter.column });
        const needle = fold(filter.value);
        if (op === 'contains') return (row) => keys[row] !== '' && fold(keys[row]!).includes(needle);
        if (op === 'startsWith') return (row) => keys[row] !== '' && fold(keys[row]!).startsWith(needle);
        if (op === 'endsWith') return (row) => keys[row] !== '' && fold(keys[row]!).endsWith(needle);
        return (row) => (needle === '' ? keys[row] === '' : keys[row] !== '' && fold(keys[row]!) === needle);
      }
      case 'in': {
        const set = new Set((filter.values ?? []).map(fold));
        return (row) => keys[row] !== '' && set.has(fold(keys[row]!));
      }
      default:
        throw new DataError('invalid-query', `the ${op} filter needs a number, date or boolean column, and "${filter.column}" is text`, { column: filter.column });
    }
  }

  if (data.kind === 'bool') {
    const keys = data.keys;
    if (op === 'isTrue') return (row) => keys[row] === 1;
    if (op === 'isFalse') return (row) => keys[row] === 0;
    if (op === 'eq' || op === 'equals' || op === 'ne') {
      const want = needKey(spec, filter.value, filter, 'true or false') as number;
      return op === 'ne' ? (row) => keys[row]! <= 1 && keys[row] !== want : (row) => keys[row] === want;
    }
    throw new DataError('invalid-query', `the ${op} filter does not apply to the boolean column "${filter.column}"`, { column: filter.column });
  }

  // numbers, integers, decimals and dates: a key per row, compared exactly
  const keys = data.keys as ArrayLike<number | bigint | null>;
  const get = data.kind === 'num' ? (row: number) => (keys[row] as number) : (row: number) => keys[row] as bigint | null;
  const present = (row: number) => isPresent(data, row);
  const value = (what: string) => needKey(spec, filter.value, filter, what);
  switch (op) {
    case 'eq':
    case 'equals': {
      const k = value('a value');
      return (row) => present(row) && compare(get(row)!, k as number | bigint) === 0;
    }
    case 'ne': {
      const k = value('a value');
      return (row) => present(row) && compare(get(row)!, k as number | bigint) !== 0;
    }
    case 'gt': {
      const k = value('a value');
      return (row) => present(row) && compare(get(row)!, k as number | bigint) > 0;
    }
    case 'gte': {
      const k = value('a value');
      return (row) => present(row) && compare(get(row)!, k as number | bigint) >= 0;
    }
    case 'lt': {
      const k = value('a value');
      return (row) => present(row) && compare(get(row)!, k as number | bigint) < 0;
    }
    case 'lte': {
      const k = value('a value');
      return (row) => present(row) && compare(get(row)!, k as number | bigint) <= 0;
    }
    case 'between': {
      const low = value('a lower value') as number | bigint;
      const high = needKey(spec, filter.value2, filter, 'an upper value (value2)') as number | bigint;
      return (row) => present(row) && compare(get(row)!, low) >= 0 && compare(get(row)!, high) <= 0;
    }
    case 'in': {
      const wanted = (filter.values ?? []).map((v) => needKey(spec, v, filter, 'values'));
      const set = new Set(wanted.map((k) => (typeof k === 'bigint' ? k.toString() : String(k))));
      return (row) => present(row) && set.has(String(get(row)));
    }
    default:
      throw new DataError('invalid-query', `the ${op} filter does not apply to the ${spec.type} column "${filter.column}"`, { column: filter.column });
  }
}

/** The rows (out of `candidates`, or of 0..n-1) that pass every test. Kept in slices, and cancellable. */
export async function selectRows(n: number, candidates: Uint32Array | null, tests: Test[], slicer: Slicer, budget: MemoryBudget): Promise<Uint32Array> {
  const out = new NumberList(Uint32Array, budget, 'the matching rows');
  try {
    const count = candidates ? candidates.length : n;
    for (let i = 0; i < count; i++) {
      const row = candidates ? candidates[i]! : i;
      let pass = true;
      for (const test of tests) {
        if (!test(row)) {
          pass = false;
          break;
        }
      }
      if (pass) out.push(row);
      if ((i & 0xffff) === 0xffff) await slicer.tick();
    }
    return out.finish();
  } catch (error) {
    out.discard();
    throw error;
  }
}
