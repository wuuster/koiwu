// @vitest-environment jsdom
import { File as NodeFile } from 'node:buffer';
import { StrictMode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createInlineSource } from '../engine';
import type { Query } from '../types';
import { readSavedView } from './use-saved-view';
import { useDataGroups, useChartData, useChartDataSet, useDataSource, useDataSummaries, useDataView, useDataViewState, useSavedView, type ViewStorage } from './index';

const file = (text: string) => new NodeFile([text], 'd.csv') as unknown as File;
const FILES = [file('day,n,label\n2026-01-01,1,a\n2026-01-02,2,b\n2026-01-03,3,a\n2026-01-04,,b\n')];
const options = { create: createInlineSource, columns: { day: 'date' as const, n: 'integer' as const } };

describe('useChartData', () => {
  it('asks the source once it is ready, again when the query changes, and waits on a null spec', async () => {
    const { result, rerender } = renderHook(
      ({ spec, query }: { spec: Parameters<typeof useChartData>[1]; query: Query }) => {
        const data = useDataSource(FILES, options);
        return useChartData(data, spec, query);
      },
      { initialProps: { spec: null as Parameters<typeof useChartData>[1], query: {} as Query } },
    );
    expect(result.current.chart).toBeNull();
    rerender({ spec: { kind: 'series', x: 'day', y: 'n' }, query: {} });
    await waitFor(() => expect(result.current.chart).not.toBeNull());
    expect(result.current.chart).toMatchObject({ kind: 'series', rows: 3, skipped: 1 });
    rerender({ spec: { kind: 'series', x: 'day', y: 'n' }, query: { filters: [{ column: 'label', op: 'equals', value: 'a' }] } });
    await waitFor(() => expect(result.current.chart).toMatchObject({ rows: 2 }));
  });
  it('reports an error for a column that cannot be charted', async () => {
    const { result } = renderHook(() => useChartData(useDataSource(FILES, options), { kind: 'histogram', column: 'label' }));
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.error!.message).toMatch(/is text/);
  });
});

describe('useChartDataSet', () => {
  it('loads several series in order, with one query', async () => {
    const { result } = renderHook(() => useChartDataSet(useDataSource(FILES, options), [{ kind: 'series', x: 'day', y: 'n' }, { kind: 'histogram', column: 'n', bins: 2 }], {}));
    await waitFor(() => expect(result.current.charts).not.toBeNull());
    expect(result.current.charts!.map((c) => c.kind)).toEqual(['series', 'histogram']);
    const none = renderHook(() => useChartDataSet(useDataSource(FILES, options), []));
    expect(none.result.current.charts).toBeNull();
  });
});

describe('useDataGroups', () => {
  it('counts and sums by a column, and waits on a null spec', async () => {
    const { result } = renderHook(() => useDataGroups(useDataSource(FILES, options), { groupBy: 'label', measures: [{ column: 'n', fn: 'sum' }] }));
    await waitFor(() => expect(result.current.groups).not.toBeNull());
    expect(result.current.groups!.map((g) => [g.key, g.values[0]])).toEqual([['a', '4'], ['b', '2']]);
    expect(result.current.truncated).toBe(false);
    const idle = renderHook(() => useDataGroups(useDataSource(FILES, options), null));
    expect(idle.result.current.groups).toBeNull();
  });
});

describe('useDataSummaries', () => {
  it('summarizes the columns named, or every column', async () => {
    const { result } = renderHook(() => {
      const data = useDataSource(FILES, options);
      return [useDataSummaries(data, ['n']), useDataSummaries(data)] as const;
    });
    await waitFor(() => expect(result.current[1].stats).not.toBeNull());
    expect(Object.keys(result.current[0].stats ?? {})).toEqual(['n']);
    expect(result.current[1].stats!['n']).toMatchObject({ count: 3, missing: 1, sum: '6' });
    expect(Object.keys(result.current[1].stats!)).toEqual(['day', 'n', 'label']);
  });
});

function memory(): ViewStorage & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

describe('useSavedView', () => {
  const setup = (storage: ViewStorage | null, extra: unknown = { widths: { n: 200 } }, over: Partial<Parameters<typeof useSavedView>[1]> = {}) => {
    const restored = vi.fn();
    const hook = renderHook(() => {
      const state = useDataViewState({ pageSize: 25 });
      const saved = useSavedView(state, { key: 'orders', storage, filterColumns: ['label'], search: true, extra, onRestoreExtra: restored, ...over });
      return { state, saved };
    });
    return { ...hook, restored };
  };

  it('keeps the sort, page size, listed filters and your settings, and puts them back in another visit', () => {
    const storage = memory();
    const a = setup(storage);
    act(() => {
      a.result.current.state.setSort([{ column: 'n', direction: 'desc' }]);
      a.result.current.state.setPageSize(100);
      a.result.current.state.setSearch('hello');
      a.result.current.state.setFilters([{ column: 'label', op: 'equals', value: 'a' }, { column: 'n', op: 'gte', value: '2' }]);
    });
    act(() => a.result.current.saved.save());
    const stored = JSON.parse(storage.map.get('orders')!);
    expect(stored.filters).toEqual([{ column: 'label', op: 'equals', value: 'a' }]); // the unlisted column's filter is not kept
    expect(stored.extra).toEqual({ widths: { n: 200 } });
    expect(a.result.current.saved.saved).toBe(true);
    const b = setup(storage);
    expect(b.result.current.saved.saved).toBe(true);
    let ok = false;
    act(() => {
      ok = b.result.current.saved.restore();
    });
    expect(ok).toBe(true);
    expect(b.result.current.state).toMatchObject({ pageSize: 100, search: 'hello', sort: [{ column: 'n', direction: 'desc' }], filters: [{ column: 'label', op: 'equals', value: 'a' }] });
    expect(b.restored).toHaveBeenCalledWith({ widths: { n: 200 } });
  });

  it('keeps no search text, and no filters, unless asked', () => {
    const storage = memory();
    const a = setup(storage, undefined, { search: false, filterColumns: [] });
    act(() => {
      a.result.current.state.setSearch('secret');
      a.result.current.state.setFilters([{ column: 'label', op: 'equals', value: 'x' }]);
    });
    act(() => a.result.current.saved.save());
    expect(storage.map.get('orders')).not.toContain('secret');
    expect(JSON.parse(storage.map.get('orders')!)).toMatchObject({ filters: [], search: '' });
  });

  it('ignores what it did not write: bad JSON, another version, unknown operators, unlisted columns, bad sizes', () => {
    const allowed = new Set(['label']);
    expect(readSavedView(null, allowed)).toBeNull();
    expect(readSavedView('{nope', allowed)).toBeNull();
    expect(readSavedView('[1]', allowed)).toBeNull();
    expect(readSavedView('{"version":2}', allowed)).toBeNull();
    const view = readSavedView(JSON.stringify({ version: 1, pageSize: -5, search: 7, sort: [{ column: 'n', direction: 'sideways' }, 3, { direction: 'asc' }], filters: [{ column: 'label', op: 'drop', value: 'x' }, { column: 'other', op: 'equals', value: 'x' }, { column: 'label', op: 'equals' }, { column: 'label', op: 'between', value: '1' }, { column: 'label', op: 'in', values: ['a', 1] }, { column: 'label', op: 'in', values: ['a'], not: true }] }), allowed)!;
    expect(view).toMatchObject({ pageSize: 0, search: '', sort: [{ column: 'n' }], filters: [{ column: 'label', op: 'in', values: ['a'], not: true }] });
  });

  it('does nothing to a page when there is nothing kept, no storage, or storage that throws', () => {
    const a = setup(memory());
    let ok = true;
    act(() => {
      ok = a.result.current.saved.restore();
    });
    expect(ok).toBe(false);
    expect(a.result.current.state.pageSize).toBe(25);
    const none = setup(null);
    act(() => none.result.current.saved.save());
    expect(none.result.current.saved.saved).toBe(false);
    const broken: ViewStorage = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    const b = setup(broken);
    act(() => b.result.current.saved.save());
    act(() => b.result.current.saved.clear());
    act(() => {
      ok = b.result.current.saved.restore();
    });
    expect(ok).toBe(false);
    expect(b.result.current.saved.saved).toBe(false);
  });

  it('clear forgets it; autoSave keeps it after a pause and not before', () => {
    vi.useFakeTimers();
    try {
      const storage = memory();
      const a = setup(storage, undefined, { autoSave: 300 });
      act(() => a.result.current.state.setPageSize(75));
      expect(storage.map.has('orders')).toBe(false);
      act(() => void vi.advanceTimersByTime(299));
      expect(storage.map.has('orders')).toBe(false);
      act(() => void vi.advanceTimersByTime(2));
      expect(JSON.parse(storage.map.get('orders')!).pageSize).toBe(75);
      act(() => a.result.current.saved.clear());
      expect(storage.map.has('orders')).toBe(false);
      expect(a.result.current.saved.saved).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('review findings', () => {
  it('HL-85: autosave does not overwrite a kept view on mount, even in StrictMode, and saves a real change', async () => {
    const storage = memory();
    storage.map.set('orders', JSON.stringify({ version: 1, sort: [{ column: 'n', direction: 'desc' }], pageSize: 100, search: '', filters: [] }));
    const before = storage.map.get('orders');
    const { result } = renderHook(
      () => {
        const state = useDataViewState({ pageSize: 25 });
        return { state, saved: useSavedView(state, { key: 'orders', storage, autoSave: 5 }) };
      },
      { wrapper: StrictMode },
    );
    await new Promise((r) => setTimeout(r, 60));
    expect(storage.map.get('orders')).toBe(before);
    act(() => void result.current.saved.restore());
    await new Promise((r) => setTimeout(r, 60));
    expect(JSON.parse(storage.map.get('orders')!)).toMatchObject({ pageSize: 100 });
    act(() => result.current.state.setPageSize(50));
    await waitFor(() => expect(JSON.parse(storage.map.get('orders')!)).toMatchObject({ pageSize: 50 }));
  });

  it('HL-86: rows of a source that went away, or was replaced, are not shown any more', async () => {
    const { result, rerender } = renderHook(
      ({ files }: { files: File[] | null }) => {
        const data = useDataSource(files, options);
        return { data, view: useDataView(data, {}, { offset: 0, limit: 10 }), charts: useChartData(data, { kind: 'series', x: 'day', y: 'n' }, {}) };
      },
      { initialProps: { files: FILES as File[] | null } },
    );
    await waitFor(() => expect(result.current.view.rows).toHaveLength(4));
    await waitFor(() => expect(result.current.charts.chart).not.toBeNull());
    rerender({ files: null });
    await waitFor(() => expect(result.current.view.rows).toEqual([]));
    expect(result.current.view.total).toBe(0);
    expect(result.current.charts.chart).toBeNull();
  });
});
