import { useMemo, useCallback, useEffect, useState, type DependencyList } from 'react';
import { useInspectable } from './inspect';
import type { HookOptions } from './options';
import { useEventCallback } from './useEventCallback';

export interface AsyncState<T> {
  data: T | undefined;
  error: unknown;
  loading: boolean;
  /** Runs the task again, keeping the current data until it finishes. */
  reload: () => void;
}

// One object per run, so a result can be matched to the run that made it.
interface Run {
  deps: DependencyList;
  // Goes up when the dependencies change, and stays the same through reloads.
  generation: number;
  attempt: number;
}

interface Result<T> {
  run: Run;
  data?: T;
  error?: unknown;
}

const sameDeps = (a: DependencyList, b: DependencyList) =>
  a.length === b.length && a.every((value, i) => Object.is(value, b[i]));

/**
 * Runs an async task on mount and again whenever `deps` change. An outdated run
 * is aborted through its `signal`, and its result is ignored.
 *
 * `data` always belongs to the current `deps`: it is cleared when they change
 * and kept during `reload`. `deps` must be primitives or memoized values.
 *
 * const { data, loading } = useAsync((signal) => fetchUser(id, signal), [id]);
 *
 * @example
 * ```tsx
 * import { useAsync } from '@koiwu/react-hooklink';
 *
 * async function loadUser(id: string, signal: AbortSignal) {
 *   const response = await fetch(`/api/users/${id}`, { signal });
 *   if (!response.ok) throw new Error(response.statusText);
 *   return (await response.json()) as { name: string };
 * }
 *
 * export function User({ id }: { id: string }) {
 *   const { data, error, loading, reload } = useAsync((signal) => loadUser(id, signal), [id]);
 *
 *   if (loading) return <p>Loading…</p>;
 *   if (error) return <button onClick={reload}>Try again</button>;
 *   return <p>{data?.name}</p>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useAsync.md
 */
export function useAsync<T>(
  task: (signal: AbortSignal) => Promise<T>,
  deps: DependencyList = [],
  options?: HookOptions,
): AsyncState<T> {
  const [run, setRun] = useState<Run>({ deps, generation: 0, attempt: 0 });
  // Adjusting state during render means no frame ever shows outdated data.
  if (!sameDeps(run.deps, deps)) setRun({ deps, generation: run.generation + 1, attempt: 0 });

  const [result, setResult] = useState<Result<T>>();
  const latestTask = useEventCallback(task);

  useEffect(() => {
    const controller = new AbortController();
    const finish = (outcome: Omit<Result<T>, 'run'>) => {
      if (!controller.signal.aborted) setResult({ run, ...outcome });
    };

    // The wrapper also catches a task that throws before returning a promise.
    new Promise<T>((resolve) => resolve(latestTask(controller.signal))).then(
      (data) => finish({ data }),
      (error: unknown) => finish({ error }),
    );

    return () => controller.abort();
  }, [run, latestTask]);

  const reload = useCallback(
    () => setRun((current) => ({ ...current, attempt: current.attempt + 1 })),
    [],
  );

  const finished = result?.run === run;

  const data = result?.run.generation === run.generation ? result.data : undefined;
  const error = finished ? result.error : undefined;
  const state = useMemo(
    () => ({ data, error, loading: !finished }),
    [data, error, finished],
  );
  useInspectable('useAsync', state, options?.label);

  return { ...state, reload };
}
