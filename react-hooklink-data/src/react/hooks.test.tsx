// @vitest-environment jsdom
import { File as NodeFile } from 'node:buffer';
import { StrictMode, type ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createInlineSource } from '../engine';
import { FakeSource, rowsFor } from '../test-support/fake-source';
import type { DataSource, EditResult, OpenOptions, Query } from '../types';
import { useDataHistory, useDataSource, useDataSummary, useDataView, useDataViewState, type DataSourceOptions } from './index';

const file = (text: string, name = 'data.csv') => new NodeFile([text], name) as unknown as File;
/** The same File objects every render: files are compared by identity, as a state variable would hold them. */
const X = [file('x')];
const csv = (n: number) => 'n,t\n' + Array.from({ length: n }, (_, i) => `${i},t${i % 4}`).join('\n') + '\n';

/** Makes real in-thread sources and remembers them. */
function recorder() {
  const made: Array<{ source: DataSource; options: OpenOptions }> = [];
  const disposed = new Set<DataSource>();
  const create = (files: File[], options: OpenOptions) => {
    const source = createInlineSource(files as never, options);
    const dispose = source.dispose.bind(source);
    source.dispose = () => {
      disposed.add(source);
      dispose();
    };
    made.push({ source, options });
    return source;
  };
  return { made, disposed, create, live: () => made.filter((m) => !disposed.has(m.source)).length };
}

/** Makes fakes that the test controls. */
function fakes() {
  const made: FakeSource[] = [];
  const create = (files: File[]) => {
    const fake = new FakeSource(files[0]?.name ?? 'f');
    made.push(fake);
    return fake as DataSource;
  };
  return { made, create };
}

const strict = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>;

describe('useDataSource', async () => {
  it('opens the files, reports progress, and closes the source on unmount', async () => {
    const rec = recorder();
    const files = [file(csv(20))];
    const { result, unmount } = renderHook(() => useDataSource(files, { create: rec.create, columns: { n: 'integer' } }));
    expect(result.current.source).not.toBeNull();
    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));
    expect(result.current.snapshot).toMatchObject({ rowCount: 20 });
    expect(result.current.snapshot.columns.map((c) => c.type)).toEqual(['integer', 'text']);
    expect(result.current.switching).toBe(false);
    unmount();
    expect(rec.live()).toBe(0);
  });

  it('shows nothing, and no source, until there are files', async () => {
    const rec = recorder();
    const { result, rerender } = renderHook(({ files }: { files: File[] | null }) => useDataSource(files, { create: rec.create }), {
      initialProps: { files: null as File[] | null },
    });
    expect(result.current.source).toBeNull();
    expect(result.current.snapshot).toMatchObject({ status: 'opening', rowCount: 0 });
    rerender({ files: [] });
    expect(result.current.source).toBeNull();
    rerender({ files: [file(csv(3))] });
    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));
    rerender({ files: null });
    expect(result.current.source).toBeNull();
    expect(rec.live()).toBe(0);
    expect(result.current.switching).toBe(false);
  });

  it('does not reopen for the same files in a new array, the same options by value, or a new create function', async () => {
    const rec = recorder();
    const a = file(csv(5));
    const { result, rerender } = renderHook(({ files, options }: { files: File[]; options: DataSourceOptions }) => useDataSource(files, options), {
      initialProps: { files: [a], options: { create: rec.create, columns: { n: 'integer' as const } } as DataSourceOptions },
    });
    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));
    rerender({ files: [a], options: { create: rec.create, columns: { n: 'integer' } } });
    rerender({ files: [a], options: { create: (f, o) => rec.create(f, o), columns: { n: 'integer' } } });
    expect(rec.made).toHaveLength(1);
    rerender({ files: [a], options: { create: rec.create, columns: { n: 'text' } } });
    await waitFor(() => expect(result.current.snapshot.columns[0]!.type).toBe('text'));
    expect(rec.made).toHaveLength(2);
    await waitFor(() => expect(rec.live()).toBe(1));
  });

  it('keeps the old source on screen while a new one opens, then swaps and closes the old one', async () => {
    const f = fakes();
    const first = file('a');
    const second = file('b', 'second.csv');
    const { result, rerender } = renderHook(({ files }: { files: File[] }) => useDataSource(files, { create: f.create }), { initialProps: { files: [first] } });
    expect(f.made).toHaveLength(1);
    act(() => f.made[0]!.ready({ rowCount: 1 }));
    expect(result.current.snapshot.rowCount).toBe(1);

    rerender({ files: [second] });
    expect(f.made).toHaveLength(2);
    expect(result.current.source).toBe(f.made[0]);
    expect(result.current.switching).toBe(true);
    expect(f.made[0]!.disposed).toBe(false);

    act(() => f.made[1]!.set({ progress: 0.5 })); // still opening: nothing changes
    expect(result.current.source).toBe(f.made[0]);

    act(() => f.made[1]!.ready({ rowCount: 2 }));
    expect(result.current.source).toBe(f.made[1]);
    expect(result.current.snapshot.rowCount).toBe(2);
    expect(result.current.switching).toBe(false);
    expect(f.made[0]!.disposed).toBe(true);
    expect(f.made[1]!.disposed).toBe(false);
  });

  it('shows a failure of the new files, rather than staying on the old data', async () => {
    const f = fakes();
    const { result, rerender } = renderHook(({ files }: { files: File[] }) => useDataSource(files, { create: f.create }), {
      initialProps: { files: [file('a')] },
    });
    act(() => f.made[0]!.ready());
    rerender({ files: [file('b', 'bad.csv')] });
    act(() => f.made[1]!.set({ status: 'error', error: { code: 'format', message: 'nope' } }));
    expect(result.current.source).toBe(f.made[1]);
    expect(result.current.snapshot.status).toBe('error');
    expect(f.made[0]!.disposed).toBe(true);
  });

  it('closes a source that was replaced before it was ever shown, and closes everything on unmount', async () => {
    const f = fakes();
    const { result, rerender, unmount } = renderHook(({ files }: { files: File[] }) => useDataSource(files, { create: f.create }), {
      initialProps: { files: [file('a')] },
    });
    act(() => f.made[0]!.ready());
    rerender({ files: [file('b', 'b.csv')] });
    rerender({ files: [file('c', 'c.csv')] }); // b never became ready
    expect(f.made).toHaveLength(3);
    expect(f.made[1]!.disposed).toBe(true);
    expect(result.current.source).toBe(f.made[0]);
    act(() => f.made[2]!.ready());
    expect(result.current.source).toBe(f.made[2]);
    expect(f.made[0]!.disposed).toBe(true);
    // a swap that finishes late must not resurrect a source that was cancelled
    act(() => f.made[1]!.ready());
    expect(result.current.source).toBe(f.made[2]);
    rerender({ files: [file('d', 'd.csv')] });
    unmount();
    expect(f.made.every((m) => m.disposed)).toBe(true);
  });

  it('leaves exactly one live source under StrictMode', async () => {
    const rec = recorder();
    const files = [file(csv(10))];
    const { result, unmount } = renderHook(() => useDataSource(files, { create: rec.create }), { wrapper: strict });
    await waitFor(() => expect(result.current.snapshot.status).toBe('ready'));
    expect(rec.live()).toBe(1);
    expect(rec.disposed.has(result.current.source!)).toBe(false);
    unmount();
    expect(rec.live()).toBe(0);
  });
});

describe('useDataView', async () => {
  it('reads a page of rows', async () => {
    const rec = recorder();
    const files = [file(csv(100))];
    const { result } = renderHook(() => {
      const data = useDataSource(files, { create: rec.create, columns: { n: 'integer' } });
      return useDataView(data, {}, { offset: 0, limit: 5 });
    });
    await waitFor(() => expect(result.current.rows.length).toBe(5));
    await waitFor(() => expect(result.current.total).toBe(100));
    expect(result.current).toMatchObject({ columns: ['n', 't'], error: null });
    expect(result.current.rows.map((r) => r.cells[0])).toEqual(['0', '1', '2', '3', '4']);
  });

  it('keeps the last page on screen while the next loads, flagged stale', async () => {
    const f = fakes();
    const { result, rerender } = renderHook(
      ({ q }: { q: number }) => {
        const data = useDataSource(X, { create: f.create });
        return useDataView(data, { search: String(q) }, { offset: 0, limit: 1 });
      },
      { initialProps: { q: 1 } },
    );
    act(() => f.made[0]!.ready());
    expect(result.current).toMatchObject({ loading: true, stale: false, rows: [] });
    await act(async () => void f.made[0]!.calls.at(-1)!.resolve(rowsFor('one')));
    expect(result.current).toMatchObject({ loading: false, stale: false });
    expect(result.current.rows[0]!.cells[0]).toBe('one');
    rerender({ q: 2 });
    expect(result.current).toMatchObject({ loading: true, stale: true });
    expect(result.current.rows[0]!.cells[0]).toBe('one'); // not blank while loading
    await act(async () => void f.made[0]!.calls.at(-1)!.resolve(rowsFor('two')));
    expect(result.current).toMatchObject({ loading: false, stale: false });
    expect(result.current.rows[0]!.cells[0]).toBe('two');
  });

  it('cancels replaced requests and shows only the latest, even when answers arrive in reverse', async () => {
    const f = fakes();
    const { result, rerender } = renderHook(
      ({ q }: { q: number }) => {
        const data = useDataSource(X, { create: f.create });
        return useDataView(data, { search: String(q) }, { offset: 0, limit: 1 });
      },
      { initialProps: { q: 0 } },
    );
    act(() => f.made[0]!.ready());
    const before = f.made[0]!.calls.length;
    for (let q = 1; q <= 100; q++) rerender({ q });
    const calls = f.made[0]!.calls;
    expect(calls).toHaveLength(before + 100);
    expect(calls.slice(0, -1).every((c) => c.signal!.aborted)).toBe(true);
    expect(calls.at(-1)!.signal!.aborted).toBe(false);
    await act(async () => {
      for (let i = calls.length - 1; i >= 0; i--) calls[i]!.resolve(rowsFor(`answer ${i}`)); // newest first, oldest last
    });
    expect(result.current.rows[0]!.cells[0]).toBe(`answer ${calls.length - 1}`);
    expect(result.current.stale).toBe(false);
  });

  it('reports an error for the current request only, and ignores a cancelled one', async () => {
    const f = fakes();
    const { result, rerender } = renderHook(
      ({ q }: { q: number }) => {
        const data = useDataSource(X, { create: f.create });
        return useDataView(data, { search: String(q) }, { offset: 0, limit: 1 });
      },
      { initialProps: { q: 0 } },
    );
    act(() => f.made[0]!.ready());
    await act(async () => void f.made[0]!.calls.at(-1)!.resolve(rowsFor('ok')));
    rerender({ q: 1 });
    await act(async () => void f.made[0]!.calls.at(-1)!.reject(new Error('bad filter')));
    expect(result.current.error?.message).toBe('bad filter');
    expect(result.current.loading).toBe(false);
    expect(result.current.rows[0]!.cells[0]).toBe('ok'); // the last good page stays
    rerender({ q: 2 }); // a new query starts clean
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(true);
    await act(async () => void f.made[0]!.calls.at(-1)!.reject(Object.assign(new Error('x'), { code: 'aborted' })));
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBe(true);
    rerender({ q: 3 });
    await act(async () => void f.made[0]!.calls.at(-1)!.reject('plain string' as unknown as Error)); // something that is not an Error is still reported as one
    expect(result.current.error?.message).toBe('plain string');
  });

  it('asks again when the file finishes opening and when the source reports a new revision', async () => {
    const f = fakes();
    const { result } = renderHook(() => useDataView(useDataSource(X, { create: f.create }), {}, { offset: 0, limit: 1 }));
    expect(f.made[0]!.calls).toHaveLength(1); // a preview while opening
    await act(async () => void f.made[0]!.calls[0]!.resolve({ ...rowsFor('first rows'), partial: true }));
    expect(result.current.partial).toBe(true);
    act(() => f.made[0]!.ready());
    expect(f.made[0]!.calls).toHaveLength(2);
    await act(async () => void f.made[0]!.calls[1]!.resolve(rowsFor('all rows')));
    expect(result.current.partial).toBe(false);
    act(() => f.made[0]!.set({ revision: 2 }));
    expect(f.made[0]!.calls).toHaveLength(3);
  });

  it('asks the new source again after the files change, with the same query', async () => {
    const f = fakes();
    const { result, rerender } = renderHook(({ files }: { files: File[] }) => useDataView(useDataSource(files, { create: f.create }), {}, { offset: 0, limit: 1 }), {
      initialProps: { files: [file('a')] },
    });
    act(() => f.made[0]!.ready());
    await act(async () => void f.made[0]!.calls.at(-1)!.resolve(rowsFor('from a')));
    rerender({ files: [file('b', 'b.csv')] });
    act(() => f.made[1]!.ready());
    expect(f.made[1]!.calls.length).toBeGreaterThan(0);
    await act(async () => void f.made[1]!.calls.at(-1)!.resolve(rowsFor('from b')));
    expect(result.current.rows[0]!.cells[0]).toBe('from b');
  });

  it('shows the error of a source that failed to open, and asks for no rows', async () => {
    const f = fakes();
    const { result } = renderHook(() => useDataView(useDataSource(X, { create: f.create }), {}, { offset: 0, limit: 1 }));
    act(() => f.made[0]!.set({ status: 'error', error: { code: 'format', message: 'this is not a CSV file' } }));
    expect(result.current.error).toMatchObject({ message: 'this is not a CSV file', code: 'format' });
    expect(result.current.rows).toEqual([]);
    expect(result.current.loading).toBe(false);
  });

  it('does nothing without a source', async () => {
    const { result } = renderHook(() => useDataView(useDataSource(null), {}, { offset: 0, limit: 1 }));
    expect(result.current).toMatchObject({ rows: [], total: 0, loading: false, error: null });
  });
});

describe('useDataSummary', async () => {
  it('summarises a column, exactly, and follows the query', async () => {
    const rec = recorder();
    const files = [file('price\n0.10\n0.20\n0.30\n')];
    const { result, rerender } = renderHook(
      ({ q }: { q: Query }) => {
        const data = useDataSource(files, { create: rec.create, columns: { price: { type: 'decimal', scale: 2 } } });
        return useDataSummary(data, 'price', q);
      },
      { initialProps: { q: {} as Query } },
    );
    await waitFor(() => expect(result.current.stats?.count).toBe(3));
    expect(result.current.stats).toMatchObject({ sum: '0.60', min: '0.10', max: '0.30' });
    rerender({ q: { filters: [{ column: 'price', op: 'gt', value: '0.10' }] } });
    await waitFor(() => expect(result.current.stats?.count).toBe(2));
    expect(result.current.stats).toMatchObject({ sum: '0.50' });
  });

  it('asks nothing without a column', async () => {
    const f = fakes();
    const { result } = renderHook(() => useDataSummary(useDataSource(X, { create: f.create }), null));
    act(() => f.made[0]!.ready());
    expect(result.current).toMatchObject({ stats: null, loading: false, error: null });
  });

  it('asks nothing of a source that cannot summarise', async () => {
    const f = fakes();
    const { result } = renderHook(() => useDataSummary(useDataSource(X, { create: f.create }), 'v'));
    act(() => f.made[0]!.ready());
    expect(result.current.loading).toBe(false); // FakeSource has no stats()
  });
});

describe('useDataHistory', async () => {
  it('edits, undoes and redoes, with flags that follow, and the view reloads', async () => {
    const rec = recorder();
    const files = [file(csv(6))];
    const { result } = renderHook(() => {
      const data = useDataSource(files, { create: rec.create });
      return { history: useDataHistory(data), view: useDataView(data, {}, { offset: 0, limit: 3 }) };
    });
    await waitFor(() => expect(result.current.view.rows).toHaveLength(3));
    await waitFor(() => expect(result.current.view.partial).toBe(false));
    expect(result.current.history).toMatchObject({ count: 0, canUndo: false, canRedo: false, busy: false });

    let answer: EditResult | undefined;
    await act(async () => {
      answer = await result.current.history.apply([{ row: 1, column: 't', value: 'changed' }]);
    });
    expect(answer).toMatchObject({ applied: 1 });
    await waitFor(() => expect(result.current.view.rows[1]!.cells[1]).toBe('changed'));
    expect(result.current.history).toMatchObject({ count: 1, canUndo: true, canRedo: false });
    expect(result.current.view.rows[1]).toMatchObject({ edited: [1] });

    await act(async () => {
      await result.current.history.undo();
    });
    await waitFor(() => expect(result.current.view.rows[1]!.cells[1]).toBe('t1'));
    expect(result.current.history).toMatchObject({ count: 0, canUndo: false, canRedo: true });
    await act(async () => {
      await result.current.history.redo();
    });
    await waitFor(() => expect(result.current.view.rows[1]!.cells[1]).toBe('changed'));
  });

  it('is busy while a call is on its way, and says so when the source cannot be edited', async () => {
    const f = fakes();
    const { result } = renderHook(() => useDataHistory(useDataSource(X, { create: f.create })));
    let release!: () => void;
    f.made[0]!.edit.apply = () => new Promise<EditResult>((resolve) => (release = () => resolve({ revision: 1, applied: 1 })));
    let pending!: Promise<unknown>;
    act(() => {
      pending = result.current.apply([{ row: 0, column: 'v', value: 'x' }]);
    });
    expect(result.current.busy).toBe(true);
    await act(async () => {
      release();
      await pending;
    });
    expect(result.current.busy).toBe(false);

    const none = renderHook(() => useDataHistory({ source: null, snapshot: f.made[0]!.snapshot, switching: false }));
    await expect(none.result.current.undo()).rejects.toMatchObject({ code: 'unsupported' });
    expect(none.result.current.busy).toBe(false);
  });
});

describe('useDataViewState', async () => {
  const setup = (options = {}) => renderHook(() => useDataViewState({ pageSize: 10, ...options }));

  it('pages: an offset from page and size, clamped at the first page', async () => {
    const { result } = setup();
    expect(result.current).toMatchObject({ page: 0, pageSize: 10, offset: 0 });
    act(() => result.current.setPage(3));
    expect(result.current.offset).toBe(30);
    act(() => result.current.setPage(-4));
    expect(result.current.page).toBe(0);
    act(() => result.current.setPage(Number.NaN));
    expect(result.current.page).toBe(0);
    expect(result.current.pageCount(0)).toBe(1);
    expect(result.current.pageCount(95)).toBe(10);
    act(() => result.current.setPage(4));
    act(() => result.current.setPageSize(25));
    expect(result.current).toMatchObject({ page: 0, pageSize: 25 });
    act(() => result.current.setPageSize(0));
    expect(result.current.pageSize).toBe(1);
  });

  it('cycles a column through ascending, descending, off; additive keeps the others in order', async () => {
    const { result } = setup();
    act(() => result.current.toggleSort('a'));
    expect(result.current.sort).toEqual([{ column: 'a', direction: 'asc' }]);
    act(() => result.current.toggleSort('a'));
    expect(result.current.sort).toEqual([{ column: 'a', direction: 'desc' }]);
    act(() => result.current.toggleSort('a'));
    expect(result.current.sort).toEqual([]);
    expect(result.current.query).toEqual({});

    act(() => result.current.toggleSort('a'));
    act(() => result.current.toggleSort('b', { additive: true }));
    expect(result.current.sort.map((s) => s.column)).toEqual(['a', 'b']);
    act(() => result.current.toggleSort('a', { additive: true })); // a goes desc but keeps its place
    expect(result.current.sort).toEqual([
      { column: 'a', direction: 'desc' },
      { column: 'b', direction: 'asc' },
    ]);
    act(() => result.current.toggleSort('a', { additive: true })); // a goes off
    expect(result.current.sort).toEqual([{ column: 'b', direction: 'asc' }]);
    act(() => result.current.toggleSort('c')); // not additive: replaces
    expect(result.current.sort).toEqual([{ column: 'c', direction: 'asc' }]);
    act(() => result.current.setSort([{ column: 'z', direction: 'desc' }]));
    expect(result.current.query.sort).toEqual([{ column: 'z', direction: 'desc' }]);
  });

  it('filters and search go back to the first page and clear the selection; sort keeps the selection', async () => {
    const { result } = setup();
    act(() => result.current.setPage(2));
    act(() => result.current.toggleSelected('0:1'));
    act(() => result.current.toggleSort('a'));
    expect(result.current).toMatchObject({ page: 0 });
    expect(result.current.selection.isSelected('0:1')).toBe(true);

    act(() => result.current.setPage(2));
    act(() => result.current.setColumnFilter('a', { op: 'gt', value: '5' }));
    expect(result.current).toMatchObject({ page: 0 });
    expect(result.current.selection.ids.size).toBe(0);
    expect(result.current.query.filters).toEqual([{ column: 'a', op: 'gt', value: '5' }]);
    act(() => result.current.setColumnFilter('b', { op: 'eq', value: '1' }));
    act(() => result.current.setColumnFilter('a', { op: 'lt', value: '9' })); // replaces a's, keeps b's
    expect(result.current.filters.map((f) => `${f.column}${f.op}`).sort()).toEqual(['alt', 'beq']);
    act(() => result.current.setColumnFilter('a', null));
    expect(result.current.filters.map((f) => f.column)).toEqual(['b']);
    act(() => result.current.setFilters([]));
    expect(result.current.query.filters).toBeUndefined();

    act(() => result.current.toggleSelected('0:2'));
    act(() => result.current.setPage(3));
    act(() => result.current.setSearch('smith'));
    expect(result.current).toMatchObject({ page: 0, search: 'smith' });
    expect(result.current.query.search).toBe('smith');
    expect(result.current.selection.ids.size).toBe(0);
  });

  it('keeps the query object when nothing about it changed', async () => {
    const { result, rerender } = setup({ sort: [{ column: 'a' }] });
    const before = result.current.query;
    rerender();
    act(() => result.current.setPage(1));
    act(() => result.current.toggleSelected('0:1'));
    expect(result.current.query).toBe(before);
    act(() => result.current.setSearch('x'));
    expect(result.current.query).not.toBe(before);
  });

  it('selects rows, the whole result with exceptions, and counts them', async () => {
    const { result } = setup();
    expect(result.current.selection).toMatchObject({ all: false });
    act(() => result.current.toggleSelected('0:1'));
    act(() => result.current.setSelected(['0:2', '0:3'], true));
    expect(result.current.selection.count(1000)).toBe(3);
    act(() => result.current.toggleSelected('0:2'));
    act(() => result.current.setSelected(['0:3'], false));
    expect([...result.current.selection.ids]).toEqual(['0:1']);

    act(() => result.current.selectAll());
    expect(result.current.selection).toMatchObject({ all: true });
    expect(result.current.selection.isSelected('0:99')).toBe(true);
    expect(result.current.selection.count(1000)).toBe(1000);
    act(() => result.current.toggleSelected('0:5')); // an exception
    act(() => result.current.setSelected(['0:6', '0:7'], false)); // page header unchecked: more exceptions
    expect(result.current.selection.isSelected('0:5')).toBe(false);
    expect(result.current.selection.count(1000)).toBe(997);
    expect(result.current.selection.count(2)).toBe(0); // never negative
    act(() => result.current.setSelected(['0:6'], true)); // checked again: no longer an exception
    expect(result.current.selection.isSelected('0:6')).toBe(true);
    expect(result.current.selection.count(1000)).toBe(998);
    act(() => result.current.clearSelection());
    expect(result.current.selection).toMatchObject({ all: false });
    expect(result.current.selection.count(1000)).toBe(0);
  });

  it('starts from its options and goes back to them on reset', async () => {
    const { result } = setup({ pageSize: 20, search: 'a', filters: [{ column: 'x', op: 'eq', value: '1' }], sort: [{ column: 'x', direction: 'desc' }] });
    expect(result.current).toMatchObject({ pageSize: 20, search: 'a' });
    act(() => result.current.setPage(4));
    act(() => result.current.setSearch('b'));
    act(() => result.current.setFilters([]));
    act(() => result.current.toggleSelected('0:1'));
    act(() => result.current.reset());
    expect(result.current).toMatchObject({ page: 0, search: 'a' });
    expect(result.current.filters).toHaveLength(1);
    expect(result.current.sort).toEqual([{ column: 'x', direction: 'desc' }]);
    expect(result.current.selection.ids.size).toBe(0);
  });
});

describe('useDataViewState settings', () => {
  const setup = (options: Parameters<typeof useDataViewState>[0]) => renderHook(() => useDataViewState(options));

  it('puts the searched columns in the query, before and with a search', () => {
    const { result } = setup({ searchColumns: ['name'] });
    expect(result.current.query).toEqual({ searchColumns: ['name'] });
    act(() => result.current.setSearch('a'));
    expect(result.current.query).toEqual({ search: 'a', searchColumns: ['name'] });
  });

  it('drops the selection when the searched columns change under a search', () => {
    const { result, rerender } = renderHook((searchColumns: string[]) => useDataViewState({ searchColumns }), { initialProps: ['name'] });
    act(() => result.current.setSearch('a'));
    act(() => result.current.selectAll());
    rerender(['name']);
    expect(result.current.selection.all).toBe(true);
    rerender(['note']);
    expect(result.current.selection.all).toBe(false);
  });

  it('breaks ties by the columns given, without showing them as the sort', () => {
    const { result } = setup({ tieBreak: [{ column: 'id', direction: 'asc' }] });
    expect(result.current.query).toEqual({ sort: [{ column: 'id', direction: 'asc' }] });
    act(() => result.current.toggleSort('date'));
    expect(result.current.sort).toEqual([{ column: 'date', direction: 'asc' }]);
    expect(result.current.query.sort).toEqual([{ column: 'date', direction: 'asc' }, { column: 'id', direction: 'asc' }]);
    // a column that is sorted by is not added again
    act(() => result.current.toggleSort('id'));
    act(() => result.current.toggleSort('id'));
    expect(result.current.query.sort).toEqual([{ column: 'id', direction: 'desc' }]);
  });

  it('keepSorted: a header goes ascending, descending and ascending again', () => {
    const { result } = setup({ keepSorted: true });
    const click = (column: string, additive = false) => act(() => result.current.toggleSort(column, { additive }));
    click('a');
    click('a');
    click('a');
    expect(result.current.sort).toEqual([{ column: 'a', direction: 'asc' }]);
    click('b', true);
    click('a', true);
    expect(result.current.sort).toEqual([{ column: 'a', direction: 'desc' }, { column: 'b', direction: 'asc' }]);
    click('a', true);
    expect(result.current.sort).toEqual([{ column: 'a', direction: 'asc' }, { column: 'b', direction: 'asc' }]);
  });
});
