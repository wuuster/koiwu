import { useEffect, useRef, useState } from 'react';
import { fromErrorInfo } from '../engine/errors';
import type { DataSource, Snapshot } from '../types';

export interface Requested<T> {
  value: T | null;
  /** A request for the current inputs is on its way. */
  loading: boolean;
  /** `value` answers earlier inputs: shown while the new answer loads, so the page does not flash empty. */
  stale: boolean;
  error: Error | null;
}

/**
 * Runs `run` when `key` changes and keeps only the answer to the latest key. A request that is replaced is
 * cancelled, and its answer, if it arrives anyway, is dropped. The last good value stays until the new one comes.
 */
export function useRequest<T>(enabled: boolean, key: string, run: (signal: AbortSignal) => Promise<T>, scope = 0): Requested<T> {
  const [result, setResult] = useState<{ key: string; scope: number; value: T } | null>(null);
  const [failure, setFailure] = useState<{ key: string; error: Error } | null>(null);
  const runRef = useRef(run);
  useEffect(() => {
    runRef.current = run;
  });

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    runRef.current(controller.signal).then(
      (value) => {
        if (controller.signal.aborted) return;
        setResult({ key, scope, value });
        setFailure(null);
      },
      (error: unknown) => {
        if (controller.signal.aborted || (error as { code?: string } | null)?.code === 'aborted') return;
        setFailure({ key, error: error instanceof Error ? error : new Error(String(error)) });
      },
    );
    return () => controller.abort();
  }, [enabled, key, scope]);

  // An answer from another source is not shown for this one, not even as stale: it is another file's rows.
  const mine = result !== null && result.scope === scope ? result : null;
  const failed = failure?.key === key;
  return {
    value: mine?.value ?? null,
    loading: enabled && mine?.key !== key && !failed,
    stale: mine !== null && mine.key !== key,
    error: failed ? failure.error : null,
  };
}

/** A source can be asked for rows once it is opening (a preview) or ready; not when it failed. */
export const canRead = (source: DataSource | null, snapshot: Snapshot) => source !== null && snapshot.status !== 'error';

const ids = new WeakMap<object, number>();
let lastId = 0;
/** A number that tells sources apart, so that asking a new source repeats a request a former one answered. */
export const sourceId = (source: DataSource | null) => {
  if (!source) return 0;
  let id = ids.get(source);
  if (id === undefined) ids.set(source, (id = ++lastId));
  return id;
};

export const snapshotError = (snapshot: Snapshot) => (snapshot.error ? fromErrorInfo(snapshot.error) : null);
