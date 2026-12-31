import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import type { Filter, Query, SortSpec } from '../types';

export interface Selection {
  /** False: `ids` are the selected rows. True: every row the query matches is selected except `ids`. */
  all: boolean;
  ids: ReadonlySet<string>;
  isSelected(id: string): boolean;
  /** How many rows are selected, given how many the query matches. */
  count(total: number): number;
}

export interface DataViewStateOptions {
  pageSize?: number;
  sort?: SortSpec[];
  filters?: Filter[];
  search?: string;
  /** The only columns the search looks in. Left out, every column. */
  searchColumns?: string[];
  /** Orders rows that tie in the chosen sort, such as `[{ column: 'id', direction: 'asc' }]`. It is in `query`, not in `sort`. */
  tieBreak?: SortSpec[];
  /** A sorted column stays sorted: a header goes ascending, descending, ascending, never back to off. */
  keepSorted?: boolean;
}

export interface UseDataViewState {
  /** What to ask the source for. The same object until sort, filters or search change. */
  query: Query;
  /** Zero-based page. */
  page: number;
  pageSize: number;
  offset: number;
  pageCount(total: number): number;
  setPage(page: number): void;
  setPageSize(pageSize: number): void;

  sort: SortSpec[];
  setSort(sort: SortSpec[]): void;
  /** Cycles ascending, descending, off for one column (no off with `keepSorted`). With `additive`, other columns keep their place in the sort. */
  toggleSort(column: string, options?: { additive?: boolean }): void;

  filters: Filter[];
  setFilters(filters: Filter[]): void;
  /** Replaces every filter on one column with this one, or removes them with null. */
  setColumnFilter(column: string, filter: Omit<Filter, 'column'> | null): void;
  search: string;
  setSearch(search: string): void;
  /** Back to the options this was started with: first page, no selection. */
  reset(): void;

  selection: Selection;
  toggleSelected(id: string): void;
  /** Selects or deselects these rows (the rows of the page on screen, for a header checkbox). */
  setSelected(ids: string[], selected: boolean): void;
  /** Selects everything the current query matches, not only the page on screen. */
  selectAll(): void;
  clearSelection(): void;
}

interface State {
  page: number;
  pageSize: number;
  sort: SortSpec[];
  filters: Filter[];
  search: string;
  all: boolean;
  ids: ReadonlySet<string>;
}

type Action =
  | { t: 'page'; page: number }
  | { t: 'size'; size: number }
  | { t: 'sort'; sort: SortSpec[] }
  | { t: 'toggleSort'; column: string; additive: boolean; keep: boolean }
  | { t: 'filters'; filters: Filter[] }
  | { t: 'columnFilter'; column: string; filter: Omit<Filter, 'column'> | null }
  | { t: 'search'; search: string }
  | { t: 'reset'; to: State }
  | { t: 'toggle'; id: string }
  | { t: 'set'; ids: string[]; selected: boolean }
  | { t: 'all' }
  | { t: 'clear' };

const NONE: ReadonlySet<string> = new Set();

/** Rows matched by a different filter or search are a different set: a selection of the old set is dropped. */
const refined = (state: State, change: Partial<State>): State => ({ ...state, ...change, page: 0, all: false, ids: NONE });

function reduce(state: State, action: Action): State {
  switch (action.t) {
    case 'page':
      return { ...state, page: Math.max(0, Math.floor(action.page) || 0) };
    case 'size':
      return { ...state, pageSize: Math.max(1, Math.floor(action.size) || 1), page: 0 };
    case 'sort':
      return { ...state, sort: action.sort, page: 0 };
    case 'toggleSort': {
      const current = state.sort.find((s) => s.column === action.column);
      const next: SortSpec | null = !current ? { column: action.column, direction: 'asc' } : current.direction !== 'desc' ? { ...current, direction: 'desc' } : action.keep ? { ...current, direction: 'asc' } : null;
      const others = action.additive ? state.sort.filter((s) => s.column !== action.column) : [];
      // keep a column where it was in the order when it only changes direction
      const sort = action.additive && current && next ? state.sort.map((s) => (s.column === action.column ? next : s)) : next ? [...others, next] : others;
      return { ...state, sort, page: 0 };
    }
    case 'filters':
      return refined(state, { filters: action.filters });
    case 'columnFilter': {
      const rest = state.filters.filter((f) => f.column !== action.column);
      return refined(state, { filters: action.filter ? [...rest, { ...action.filter, column: action.column }] : rest });
    }
    case 'search':
      return refined(state, { search: action.search });
    case 'reset':
      return action.to;
    case 'toggle': {
      const ids = new Set(state.ids);
      if (!ids.delete(action.id)) ids.add(action.id);
      return { ...state, ids };
    }
    case 'set': {
      // with `all`, ids are the exceptions, so selecting a row removes it from them
      const ids = new Set(state.ids);
      const add = state.all ? !action.selected : action.selected;
      for (const id of action.ids) {
        if (add) ids.add(id);
        else ids.delete(id);
      }
      return { ...state, ids };
    }
    case 'all':
      return { ...state, all: true, ids: NONE };
    case 'clear':
      return { ...state, all: false, ids: NONE };
  }
}

const initial = (options: DataViewStateOptions): State => ({
  page: 0,
  pageSize: Math.max(1, options.pageSize ?? 50),
  sort: options.sort ?? [],
  filters: options.filters ?? [],
  search: options.search ?? '',
  all: false,
  ids: NONE,
});

/**
 * The state of a table or chart view: page, sort, filters, search and selection, as plain data to hand to
 * `useDataView`. Changing the filters or search returns to the first page and clears the selection; changing
 * the sort returns to the first page and keeps it.
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/queries.md
 */
export function useDataViewState(options: DataViewStateOptions = {}): UseDataViewState {
  const [state, dispatch] = useReducer(reduce, options, initial);
  const { page, pageSize, sort, filters, search, all, ids } = state;

  // settings, not state: read as they are now, and compared by what they say so that a new array is not a new query
  const { keepSorted = false } = options;
  const settings = JSON.stringify([options.searchColumns, options.tieBreak]);
  const query = useMemo<Query>(() => {
    const [searchColumns, tieBreak] = JSON.parse(settings) as [string[] | null, SortSpec[] | null];
    const q: Query = {};
    const order = [...sort, ...(tieBreak ?? []).filter((tie) => !sort.some((s) => s.column === tie.column))];
    if (order.length) q.sort = order;
    if (filters.length) q.filters = filters;
    if (search) q.search = search;
    // named before anything is typed too, so that the engine can read those columns ahead
    if (searchColumns) q.searchColumns = searchColumns;
    return q;
  }, [sort, filters, search, settings]);

  // other searched columns match other rows, so this is a different set too
  const columns = JSON.stringify(options.searchColumns);
  const searched = useRef(columns);
  useEffect(() => {
    if (searched.current === columns) return;
    searched.current = columns;
    if (search) dispatch({ t: 'search', search });
  }, [columns, search]);

  const selection = useMemo<Selection>(
    () => ({
      all,
      ids,
      isSelected: (id) => (all ? !ids.has(id) : ids.has(id)),
      count: (total) => (all ? Math.max(0, total - ids.size) : ids.size),
    }),
    [all, ids],
  );

  const startedWith = useMemo(() => initial(options), [options.pageSize, options.sort, options.filters, options.search]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    query,
    page,
    pageSize,
    offset: page * pageSize,
    pageCount: useCallback((total: number) => Math.max(1, Math.ceil(total / pageSize)), [pageSize]),
    setPage: useCallback((p: number) => dispatch({ t: 'page', page: p }), []),
    setPageSize: useCallback((size: number) => dispatch({ t: 'size', size }), []),
    sort,
    setSort: useCallback((s: SortSpec[]) => dispatch({ t: 'sort', sort: s }), []),
    toggleSort: useCallback((column: string, o: { additive?: boolean } = {}) => dispatch({ t: 'toggleSort', column, additive: !!o.additive, keep: keepSorted }), [keepSorted]),
    filters,
    setFilters: useCallback((f: Filter[]) => dispatch({ t: 'filters', filters: f }), []),
    setColumnFilter: useCallback((column: string, filter: Omit<Filter, 'column'> | null) => dispatch({ t: 'columnFilter', column, filter }), []),
    search,
    setSearch: useCallback((s: string) => dispatch({ t: 'search', search: s }), []),
    reset: useCallback(() => dispatch({ t: 'reset', to: startedWith }), [startedWith]),
    selection,
    toggleSelected: useCallback((id: string) => dispatch({ t: 'toggle', id }), []),
    setSelected: useCallback((list: string[], selected: boolean) => dispatch({ t: 'set', ids: list, selected }), []),
    selectAll: useCallback(() => dispatch({ t: 'all' }), []),
    clearSelection: useCallback(() => dispatch({ t: 'clear' }), []),
  };
}
