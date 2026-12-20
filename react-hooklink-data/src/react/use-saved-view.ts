import { useCallback, useEffect, useRef, useState } from 'react';
import type { Filter, FilterOp, SortSpec } from '../types';
import type { UseDataViewState } from './use-data-view-state';

/** Somewhere to keep a string by key: `localStorage` and `sessionStorage` fit. */
export interface ViewStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** What is kept. Plain data: no rows, no row ids, and filter values only for the columns you list. */
export interface SavedView {
  version: 1;
  sort: SortSpec[];
  pageSize: number;
  search: string;
  filters: Filter[];
  /** Anything else of yours worth keeping with the view: column widths, chart settings. Must survive JSON. */
  extra?: unknown;
}

export interface SavedViewOptions {
  /** Where it is kept under. */
  key: string;
  /** Default: `localStorage` when there is one. */
  storage?: ViewStorage | null;
  /**
   * The columns whose filter values may be kept. Default none: a filter value is often what a person typed, so it is
   * kept only for columns you name. The sort and page size are always kept; the search text is kept with `search: true`.
   */
  filterColumns?: string[];
  search?: boolean;
  /** Your own settings to keep and give back. */
  extra?: unknown;
  /** Called with `extra` when a view is restored. */
  onRestoreExtra?: (extra: unknown) => void;
  /** Keep the view whenever it changes, after it has been still for this many milliseconds. Default: only when `save()` is called. */
  autoSave?: number | false;
}

export interface UseSavedView {
  /** There is a kept view under this key. */
  saved: boolean;
  /** Keeps the view as it is now. */
  save(): void;
  /** Puts the kept view back. False when there is none, or what was kept cannot be used. */
  restore(): boolean;
  /** Forgets the kept view. */
  clear(): void;
}

const DIRECTIONS = new Set(['asc', 'desc']);
const COLLATIONS = new Set(['locale', 'natural', 'code']);
const OPS = new Set<FilterOp>(['equals', 'eq', 'ne', 'gt', 'gte', 'lt', 'lte', 'between', 'contains', 'startsWith', 'endsWith', 'in', 'isMissing', 'isPresent', 'isInvalid', 'isTrue', 'isFalse']);

const NO_OPERAND = new Set<FilterOp>(['isMissing', 'isPresent', 'isInvalid', 'isTrue', 'isFalse']);

const defaultStorage = (): ViewStorage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null; // access is refused in some private modes
  }
};

const text = (v: unknown): v is string => typeof v === 'string';

/**
 * What a stored string is worth: only what we could have written, and only for the columns allowed. Never throws.
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/chart-data.md
 */
export function readSavedView(raw: string | null, allowed: ReadonlySet<string>): SavedView | null {
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object') return null;
  const p = parsed as Record<string, unknown>;
  if (p['version'] !== 1) return null;
  const sort: SortSpec[] = [];
  if (Array.isArray(p['sort'])) {
    for (const s of p['sort'].slice(0, 20)) {
      const o = s as Record<string, unknown> | null;
      if (!o || !text(o['column'])) continue;
      sort.push({
        column: o['column'],
        ...(text(o['direction']) && DIRECTIONS.has(o['direction']) ? { direction: o['direction'] as 'asc' | 'desc' } : {}),
        ...(text(o['collation']) && COLLATIONS.has(o['collation']) ? { collation: o['collation'] as 'locale' } : {}),
      });
    }
  }
  const filters: Filter[] = [];
  if (Array.isArray(p['filters'])) {
    for (const f of p['filters'].slice(0, 50)) {
      const o = f as Record<string, unknown> | null;
      if (!o || !text(o['column']) || !allowed.has(o['column']) || !text(o['op']) || !OPS.has(o['op'] as FilterOp)) continue;
      const op = o['op'] as FilterOp;
      const values = Array.isArray(o['values']) && o['values'].every(text) ? (o['values'] as string[]).slice(0, 1000) : null;
      // A filter with its operand missing or unreadable is dropped rather than kept half-formed.
      if (op === 'in' ? values === null : !NO_OPERAND.has(op) && !text(o['value'])) continue;
      if (op === 'between' && !text(o['value2'])) continue;
      filters.push({
        column: o['column'],
        op: o['op'] as FilterOp,
        ...(text(o['value']) ? { value: o['value'] } : {}),
        ...(text(o['value2']) ? { value2: o['value2'] } : {}),
        ...(values ? { values } : {}),
        ...(o['caseSensitive'] === true ? { caseSensitive: true } : {}),
        ...(o['not'] === true ? { not: true } : {}),
      });
    }
  }
  const size = Number(p['pageSize']);
  return {
    version: 1,
    sort,
    filters,
    pageSize: Number.isFinite(size) && size >= 1 && size <= 10_000 ? Math.floor(size) : 0,
    search: text(p['search']) ? p['search'].slice(0, 1000) : '',
    ...('extra' in p ? { extra: p['extra'] } : {}),
  };
}

/**
 * Keeps the sort, page size, chosen filters and your own settings (column widths, chart choices) between visits, and puts
 * them back when asked. Nothing is read or written until you call `save` or `restore` (or turn on `autoSave`), so a
 * server-rendered page and its first client render match; call `restore()` in an effect or an event handler. What is
 * read back is checked, since storage can hold anything: a value that is not what was written is ignored.
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/chart-data.md
 */
export function useSavedView(state: UseDataViewState, options: SavedViewOptions): UseSavedView {
  const { key, filterColumns = [], search = false, autoSave = false } = options;
  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  const [saved, setSaved] = useState(false);
  const latest = useRef({ state, options, storage });
  useEffect(() => {
    latest.current = { state, options, storage };
  });
  const allowedKey = filterColumns.join('\u0000');

  const build = useCallback((): SavedView => {
    const { state: s, options: o } = latest.current;
    const allowed = new Set(o.filterColumns ?? []);
    return {
      version: 1,
      sort: s.sort,
      pageSize: s.pageSize,
      search: o.search ? s.search : '',
      filters: s.filters.filter((f) => allowed.has(f.column)),
      ...(o.extra === undefined ? {} : { extra: o.extra }),
    };
  }, []);

  const save = useCallback(() => {
    const { storage: store } = latest.current;
    if (!store) return;
    try {
      store.setItem(key, JSON.stringify(build()));
      setSaved(true);
    } catch {
      // storage is full or refused: the view simply is not kept
    }
  }, [build, key]);

  const restore = useCallback((): boolean => {
    const { state: s, options: o, storage: store } = latest.current;
    if (!store) return false;
    let view: SavedView | null;
    try {
      view = readSavedView(store.getItem(key), new Set(o.filterColumns ?? []));
    } catch {
      return false;
    }
    if (!view) return false;
    s.setSort(view.sort);
    if (view.pageSize > 0) s.setPageSize(view.pageSize);
    s.setFilters(view.filters);
    if (o.search) s.setSearch(view.search);
    if ('extra' in view) o.onRestoreExtra?.(view.extra);
    setSaved(true);
    return true;
  }, [key]);

  const clear = useCallback(() => {
    try {
      latest.current.storage?.removeItem(key);
    } catch {
      // nothing to forget
    }
    setSaved(false);
  }, [key]);

  // Whether something is kept, found after the first render so that the first render matches the server's.
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- storage is only readable on the client, after hydration
      setSaved(storage?.getItem(key) != null);
    } catch {
      setSaved(false);
    }
  }, [key, storage]);

  const signature = JSON.stringify([state.sort, state.pageSize, search ? state.search : '', state.filters, options.extra, allowedKey]);
  // Only a real change is saved. Mounting (which React in StrictMode does twice) leaves what is kept alone, so a
  // view that is kept is not overwritten with the defaults before it has been restored.
  const lastSaved = useRef(signature);
  useEffect(() => {
    if (autoSave === false) return;
    if (lastSaved.current === signature) return;
    lastSaved.current = signature;
    const timer = setTimeout(save, autoSave);
    return () => clearTimeout(timer);
  }, [signature, autoSave, save]);

  return { saved, save, restore, clear };
}
