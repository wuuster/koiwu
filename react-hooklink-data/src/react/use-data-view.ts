import { useRequest, canRead, snapshotError, sourceId } from './use-request';
import type { UseDataSource } from './use-data-source';
import type { AggregateRow, AggregateSpec, ChartResult, ChartSpec, DataRow, Query, Rows, Stats } from '../types';

export interface UseDataView {
  /** The latest answer, or null before the first. */
  result: Rows | null;
  rows: DataRow[];
  /** How many rows match the query (before paging). */
  total: number;
  /** Column keys of `rows[i].cells`, in order. */
  columns: string[];
  /** True while the file is still opening and only its first rows are shown. */
  partial: boolean;
  loading: boolean;
  /** `rows` belong to an earlier query or page and a newer answer is loading. */
  stale: boolean;
  error: Error | null;
}

export interface Page {
  offset: number;
  limit: number;
  /** Column keys to return; default all. */
  columns?: string[];
}

/**
 * One page of rows for a query. Changing the query or page cancels the earlier request, so an old answer never
 * replaces a newer one; the rows on screen stay until the new ones arrive. Editing, undoing or changing a
 * column type reloads the page.
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/queries.md
 */
export function useDataView(data: UseDataSource, query: Query, page: Page): UseDataView {
  const { source, snapshot } = data;
  const enabled = canRead(source, snapshot);
  const key = JSON.stringify([sourceId(source), snapshot.status, snapshot.revision, query, page]);
  const request = useRequest<Rows>(enabled, key, (signal) => source!.getRows(query, page, { signal }), sourceId(source));
  const result = request.value;
  return {
    result,
    rows: result?.rows ?? [],
    total: result?.total ?? 0,
    columns: result?.columns ?? [],
    partial: result?.partial ?? false,
    loading: request.loading,
    stale: request.stale,
    error: request.error ?? snapshotError(snapshot),
  };
}

export interface UseDataSummary {
  stats: (Stats & { revision: number }) | null;
  loading: boolean;
  stale: boolean;
  error: Error | null;
}

/**
 * Count, missing, invalid, min, max and exact sums for one column of the rows a query matches.
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/queries.md
 */
export function useDataSummary(data: UseDataSource, column: string | null, query: Query = {}, options: { unique?: boolean } = {}): UseDataSummary {
  const { source, snapshot } = data;
  const enabled = canRead(source, snapshot) && snapshot.status === 'ready' && column !== null && !!source?.stats;
  const key = JSON.stringify([sourceId(source), snapshot.revision, column, query, options]);
  const request = useRequest(enabled, key, (signal) => source!.stats!(column!, query, { ...options, signal }), sourceId(source));
  return { stats: request.value, loading: request.loading, stale: request.stale, error: request.error };
}

export interface UseChartData {
  /** The reduced numbers for the spec, or null before the first answer or when the source cannot chart. */
  chart: ChartResult | null;
  loading: boolean;
  /** `chart` answers an earlier spec or query and a newer answer is loading. */
  stale: boolean;
  error: Error | null;
}

/**
 * The numbers a chart draws, reduced by the engine: a downsampled line, histogram bins, a scatter sample or candles. The
 * source is asked again when the spec, the query or the data changes, and an old answer never replaces a newer one. Pass
 * `null` for a spec to wait.
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/queries.md
 */
export function useChartData(data: UseDataSource, spec: ChartSpec | null, query: Query = {}): UseChartData {
  const { source, snapshot } = data;
  const enabled = canRead(source, snapshot) && snapshot.status === 'ready' && spec !== null && !!source?.chart;
  const key = JSON.stringify([sourceId(source), snapshot.revision, spec, query]);
  const request = useRequest<ChartResult>(enabled, key, (signal) => source!.chart!(spec!, query, { signal }), sourceId(source));
  return { chart: request.value, loading: request.loading, stale: request.stale, error: request.error };
}

export interface UseDataSummaries {
  /** Statistics by column key. */
  stats: Record<string, Stats> | null;
  loading: boolean;
  stale: boolean;
  error: Error | null;
}

/**
 * Most columns summarized at once when none are named: a very wide file does not start hundreds of passes.
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/queries.md
 */
export const MAX_SUMMARY_COLUMNS = 100;

/**
 * `useDataSummary` for several columns at once (all of them, up to 100, when none are named).
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/queries.md
 */
export function useDataSummaries(data: UseDataSource, columns?: string[], query: Query = {}, options: { unique?: boolean } = {}): UseDataSummaries {
  const { source, snapshot } = data;
  const names = columns ?? snapshot.columns.slice(0, MAX_SUMMARY_COLUMNS).map((c) => c.key);
  const enabled = canRead(source, snapshot) && snapshot.status === 'ready' && names.length > 0 && !!source?.stats;
  const key = JSON.stringify([sourceId(source), snapshot.revision, names, query, options]);
  const request = useRequest(enabled, key, async (signal) => {
    const all = await Promise.all(names.map((name) => source!.stats!(name, query, { ...options, signal })));
    return Object.fromEntries(names.map((name, i) => [name, all[i]!]));
  }, sourceId(source));
  return { stats: request.value, loading: request.loading, stale: request.stale, error: request.error };
}

export interface UseChartDataSet {
  /** One answer per spec, in order; null before the first. */
  charts: ChartResult[] | null;
  loading: boolean;
  stale: boolean;
  error: Error | null;
}

/**
 * `useChartData` for several specs at once (the lines of one chart), sharing a query. At most 12.
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/queries.md
 */
export function useChartDataSet(data: UseDataSource, specs: ChartSpec[], query: Query = {}): UseChartDataSet {
  const { source, snapshot } = data;
  const list = specs.slice(0, 12);
  const enabled = canRead(source, snapshot) && snapshot.status === 'ready' && list.length > 0 && !!source?.chart;
  const key = JSON.stringify([sourceId(source), snapshot.revision, list, query]);
  const request = useRequest<ChartResult[]>(enabled, key, (signal) => Promise.all(list.map((spec) => source!.chart!(spec, query, { signal }))), sourceId(source));
  return { charts: request.value, loading: request.loading, stale: request.stale, error: request.error };
}

export interface UseDataGroups {
  groups: AggregateRow[] | null;
  /** There are more groups than `limit`; only the first are returned. */
  truncated: boolean;
  loading: boolean;
  stale: boolean;
  error: Error | null;
}

/**
 * Counts, sums, means, minimums and maximums for each value of a column, for the rows a query matches (a bar chart or a donut).
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/queries.md
 */
export function useDataGroups(data: UseDataSource, spec: AggregateSpec | null, query: Query = {}): UseDataGroups {
  const { source, snapshot } = data;
  const enabled = canRead(source, snapshot) && snapshot.status === 'ready' && spec !== null && !!source?.aggregate;
  const key = JSON.stringify([sourceId(source), snapshot.revision, spec, query]);
  const request = useRequest(enabled, key, (signal) => source!.aggregate!(spec!, query, { signal }), sourceId(source));
  return { groups: request.value?.groups ?? null, truncated: request.value?.truncated ?? false, loading: request.loading, stale: request.stale, error: request.error };
}
