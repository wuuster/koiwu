import type { Filter, Query } from '@koiwu/react-hooklink-data';
import type { UseDataViewState } from '@koiwu/react-hooklink-data/react';
import { useMemo } from 'react';

/**
 * The query for a chart that is linked to a shared view: every filter and the search, except the filters on the
 * columns the chart itself lets a person choose. A chart that hid its own choice would show only what is chosen and leave
 * nothing to change the choice to.
 */
export function useLinkedQuery(state: UseDataViewState | undefined, own: string[]): Query {
  const ownKey = own.join('\u0000');
  const filters = state?.filters;
  const search = state?.search ?? '';
  const searchColumns = state?.query.searchColumns;
  return useMemo(() => {
    if (!state) return {};
    const mine = new Set(ownKey ? ownKey.split('\u0000') : []);
    const kept = (filters ?? []).filter((f) => !mine.has(f.column));
    return { ...(kept.length > 0 ? { filters: kept } : {}), ...(search ? { search, ...(searchColumns ? { searchColumns } : {}) } : {}) };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the filters and search are the whole of what is read
  }, [filters, search, searchColumns, ownKey]);
}

/** The text values chosen on a column by `equals` or `in` filters: what to highlight in a bar or donut. */
export function chosenValues(state: UseDataViewState | undefined, column: string): string[] {
  const out: string[] = [];
  for (const f of state?.filters ?? []) {
    if (f.column !== column || f.not) continue;
    if (f.op === 'equals' || f.op === 'eq') {
      if (f.value !== undefined) out.push(f.value);
    } else if (f.op === 'in') out.push(...(f.values ?? []));
  }
  return out;
}

/** Chooses a value on a column (replacing the choice), or adds it to or takes it from the choice with `additive`. */
export function chooseValue(state: UseDataViewState, column: string, value: string, additive: boolean) {
  const current = chosenValues(state, column);
  const next = additive ? (current.includes(value) ? current.filter((v) => v !== value) : [...current, value]) : current.length === 1 && current[0] === value ? [] : [value];
  const rest = state.filters.filter((f) => f.column !== column);
  const filter: Filter | null = next.length === 0 ? null : next.length === 1 ? { column, op: 'equals', value: next[0]!, caseSensitive: true } : { column, op: 'in', values: next, caseSensitive: true };
  state.setFilters(filter ? [...rest, filter] : rest);
  return next;
}

export interface Range {
  from: string;
  to: string;
  /** True when `to` is not itself in the range (it was chosen with `lt`). */
  open?: true;
}

/** The range chosen on a column: `gte` and `lt` filters (or `lte`, for a closed end) or a `between`. */
export function chosenRange(state: UseDataViewState | undefined, column: string): Range | null {
  let from: string | undefined;
  let to: string | undefined;
  let open = false;
  for (const f of state?.filters ?? []) {
    if (f.column !== column || f.not) continue;
    if (f.op === 'between' && f.value !== undefined && f.value2 !== undefined) return { from: f.value, to: f.value2 };
    if (f.op === 'gte' && f.value !== undefined) from = f.value;
    if ((f.op === 'lt' || f.op === 'lte') && f.value !== undefined) {
      to = f.value;
      open = f.op === 'lt';
    }
  }
  return from !== undefined && to !== undefined ? { from, to, ...(open ? { open: true as const } : {}) } : null;
}

/** Chooses a range on a column, or clears it with null. `closed` includes the upper end, as the last bin of a histogram does. */
export function chooseRange(state: UseDataViewState, column: string, range: Range | null, closed = true) {
  const rest = state.filters.filter((f) => f.column !== column);
  if (!range) return state.setFilters(rest);
  state.setFilters(closed ? [...rest, { column, op: 'between', value: range.from, value2: range.to }] : [...rest, { column, op: 'gte', value: range.from }, { column, op: 'lt', value: range.to }]);
}
