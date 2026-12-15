import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useAsync } from './useAsync';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

const never = () => new Promise<never>(() => {});

// Settles a promise and lets React apply the result.
const settle = (finish: () => void) => act(async () => finish());

describe('useAsync', () => {
  it('reports loading, then the data', async () => {
    const request = deferred<string>();
    const { result } = renderHook(() => useAsync(() => request.promise));
    expect(result.current).toMatchObject({ loading: true, data: undefined });

    await settle(() => request.resolve('done'));

    expect(result.current).toMatchObject({ loading: false, data: 'done', error: undefined });
  });

  it('reports a rejection, and a task that throws straight away', async () => {
    const failure = new Error('nope');
    const rejected = renderHook(() => useAsync(() => Promise.reject(failure)));
    const thrown = renderHook(() =>
      useAsync((): Promise<never> => {
        throw failure;
      }),
    );

    await act(async () => {});

    expect(rejected.result.current).toMatchObject({ loading: false, error: failure });
    expect(thrown.result.current).toMatchObject({ loading: false, error: failure });
  });

  it('clears data when it returns to dependencies it has had before', async () => {
    const first = ['a'];
    const second = ['b'];
    const requests: ((value: string) => void)[] = [];
    const task = () => new Promise<string>((resolve) => requests.push(resolve));
    const { result, rerender } = renderHook(({ deps }) => useAsync(task, deps), {
      initialProps: { deps: first },
    });
    await settle(() => requests[requests.length - 1]!('old'));
    expect(result.current.data).toBe('old');

    rerender({ deps: second });
    rerender({ deps: first });

    expect(result.current).toMatchObject({ loading: true, data: undefined });
  });

  it('aborts an outdated run and ignores its late result', async () => {
    const requests = [deferred<string>(), deferred<string>()] as const;
    const signals: AbortSignal[] = [];
    const { result, rerender } = renderHook(
      ({ id }: { id: 0 | 1 }) =>
        useAsync(
          (signal) => {
            signals[id] = signal;
            return requests[id].promise;
          },
          [id],
        ),
      { initialProps: { id: 0 as 0 | 1 } },
    );

    rerender({ id: 1 });
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);

    await settle(() => requests[1].resolve('new'));
    await settle(() => requests[0].resolve('old'));

    expect(result.current.data).toBe('new');
  });

  it('keeps data during reload but clears it when deps change', async () => {
    let request = deferred<string>();
    const { result, rerender } = renderHook(({ id }) => useAsync(() => request.promise, [id]), {
      initialProps: { id: 1 },
    });
    await settle(() => request.resolve('one'));

    request = deferred();
    act(() => result.current.reload());
    expect(result.current).toMatchObject({ loading: true, data: 'one' });
    await settle(() => request.resolve('one again'));
    expect(result.current).toMatchObject({ loading: false, data: 'one again' });

    request = deferred();
    rerender({ id: 2 });
    expect(result.current).toMatchObject({ loading: true, data: undefined });
  });

  it('does not run again on an unrelated render', () => {
    const task = vi.fn(never);
    const { rerender } = renderHook(() => useAsync(task, [1]));
    const runs = task.mock.calls.length;

    rerender();

    expect(task.mock.calls.length).toBe(runs);
  });

  it('aborts when the component unmounts', () => {
    const signals: AbortSignal[] = [];
    const { unmount } = renderHook(() =>
      useAsync((signal) => {
        signals.push(signal);
        return never();
      }),
    );

    unmount();

    expect(signals.every((signal) => signal.aborted)).toBe(true);
  });
});
