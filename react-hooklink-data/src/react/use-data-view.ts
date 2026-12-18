import { useRequest, canRead, snapshotError, sourceId } from './use-request';
import type { UseDataSource } from './use-data-source';
import type { DataRow, Query, Rows, Stats } from '../types';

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
 */
export function useDataView(data: UseDataSource, query: Query, page: Page): UseDataView {
  const { source, snapshot } = data;
  const enabled = canRead(source, snapshot);
  const key = JSON.stringify([sourceId(source), snapshot.status, snapshot.revision, query, page]);
  const request = useRequest<Rows>(enabled, key, (signal) => source!.getRows(query, page, { signal }));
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

/** Count, missing, invalid, min, max and exact sums for one column of the rows a query matches. */
export function useDataSummary(data: UseDataSource, column: string | null, query: Query = {}, options: { unique?: boolean } = {}): UseDataSummary {
  const { source, snapshot } = data;
  const enabled = canRead(source, snapshot) && snapshot.status === 'ready' && column !== null && !!source?.stats;
  const key = JSON.stringify([sourceId(source), snapshot.revision, column, query, options]);
  const request = useRequest(enabled, key, (signal) => source!.stats!(column!, query, { ...options, signal }));
  return { stats: request.value, loading: request.loading, stale: request.stale, error: request.error };
}
