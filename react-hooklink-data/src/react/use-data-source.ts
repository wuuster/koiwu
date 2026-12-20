import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createDataSource } from '../index';
import type { SourceOptions } from '../client/source';
import type { DataSource, OpenOptions, Snapshot } from '../types';

export type DataSourceOptions = OpenOptions &
  SourceOptions & {
    /**
     * Makes the source. The default runs the engine in a Web Worker. Pass `createInlineSource` from
     * "@koiwu/react-hooklink-data/engine" for tests, or your own source (a server, for example).
     * Changing this function does not reopen the files.
     */
    create?: (files: File[], options: OpenOptions & SourceOptions) => DataSource;
  };

export interface UseDataSource {
  /** The source to read from, or null before any files are given. */
  source: DataSource | null;
  snapshot: Snapshot;
  /** True while a new source is opening and the previous one is still shown. */
  switching: boolean;
}

const EMPTY: Snapshot = {
  status: 'opening',
  revision: 0,
  columns: [],
  rowCount: 0,
  progress: 0,
  files: [],
  issues: { items: [], counts: {}, capped: false },
  incomplete: false,
  error: null,
  memory: { used: 0, peak: 0, limit: 0 },
  edits: { count: 0, canUndo: false, canRedo: false },
  warnings: {},
};

const sameFiles = (a: File[] | null | undefined, b: File[] | null | undefined) =>
  a === b || (!!a && !!b && a.length === b.length && a.every((file, i) => file === b[i]));

const noop = () => () => {};

/**
 * Opens files and keeps the source alive for as long as the component uses it.
 *
 * - Files are compared by identity (a new array holding the same `File` objects does not reopen).
 * - Options are compared by value.
 * - When the files change, the new source opens while the old one stays on screen; the old one is closed
 *   when the new one is ready (or has failed, so the failure is shown rather than hidden).
 * - Sources are made in effects, never during render, so StrictMode and concurrent rendering are safe.
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/data-engine.md
 */
export function useDataSource(files: File[] | null | undefined, options: DataSourceOptions = {}): UseDataSource {
  const { create, ...open } = options;
  const key = JSON.stringify(open);

  // Same files in a new array: keep the old array, so nothing below sees a change.
  const [stable, setStable] = useState(files);
  if (!sameFiles(stable, files)) setStable(files);

  const [active, setActive] = useState<DataSource | null>(null);
  const [switching, setSwitching] = useState(false);
  const noFiles = !stable || stable.length === 0;
  // No files: nothing to show (the source that was open is closed by the effect below).
  if (noFiles && active !== null) setActive(null);
  if (noFiles && switching) setSwitching(false);
  const activeRef = useRef<DataSource | null>(null);
  const createRef = useRef(create);
  useEffect(() => {
    createRef.current = create;
  });

  useEffect(() => {
    if (!stable || stable.length === 0) {
      const old = activeRef.current;
      activeRef.current = null;
      old?.dispose();
      return;
    }
    const make = createRef.current ?? createDataSource;
    const next = make(stable, JSON.parse(key) as OpenOptions & SourceOptions);
    let cancelled = false;
    let stop: (() => void) | undefined;
    const promote = () => {
      stop?.();
      stop = undefined;
      if (cancelled) return;
      const old = activeRef.current;
      activeRef.current = next;
      setActive(next);
      setSwitching(false);
      if (old && old !== next) old.dispose();
    };
    if (!activeRef.current) promote();
    else {
      setSwitching(true);
      const check = () => {
        if (next.getSnapshot().status !== 'opening') promote();
      };
      stop = next.subscribe(check);
      check();
    }
    return () => {
      cancelled = true;
      stop?.();
      if (activeRef.current !== next) next.dispose(); // never shown: close it
    };
  }, [stable, key]);

  useEffect(
    () => () => {
      const old = activeRef.current;
      activeRef.current = null;
      old?.dispose();
    },
    [],
  );

  const subscribe = useCallback((listener: () => void) => (active ? active.subscribe(listener) : noop()), [active]);
  const snapshot = useSyncExternalStore(
    subscribe,
    () => (active ? active.getSnapshot() : EMPTY),
    () => EMPTY,
  );
  return { source: active, snapshot, switching };
}
