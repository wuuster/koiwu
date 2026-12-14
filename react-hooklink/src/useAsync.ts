import { useCallback, useEffect, useState, type DependencyList } from 'react';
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
 */
export function useAsync<T>(
  task: (signal: AbortSignal) => Promise<T>,
  deps: DependencyList = [],
): AsyncState<T> {
  const [run, setRun] = useState<Run>({ deps, attempt: 0 });
  // Adjusting state during render means no frame ever shows outdated data.
  if (!sameDeps(run.deps, deps)) setRun({ deps, attempt: 0 });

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
    () => setRun((current) => ({ deps: current.deps, attempt: current.attempt + 1 })),
    [],
  );

  const finished = result?.run === run;

  return {
    data: result && result.run.deps === run.deps ? result.data : undefined,
    error: finished ? result.error : undefined,
    loading: !finished,
    reload,
  };
}
