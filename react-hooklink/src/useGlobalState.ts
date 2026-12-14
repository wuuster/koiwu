import { useCallback, useState, useSyncExternalStore, type SetStateAction } from 'react';
import { createEmitter } from './createEmitter';

const values = new Map<string, unknown>();
// The annotation lets apps that never use this hook leave it out.
const changes = /* @__PURE__ */ createEmitter();

/**
 * Like `useState`, but every component using the same `key` shares the value.
 * The first `initialValue` used for a key wins, so use one type per key.
 * The value lasts until the page is reloaded.
 */
export function useGlobalState<T>(
  key: string,
  initialValue: T | (() => T),
): readonly [T, (action: SetStateAction<T>) => void] {
  const [initial] = useState(initialValue);

  const value = useSyncExternalStore(
    changes.subscribe,
    () => {
      if (!values.has(key)) values.set(key, initial);
      return values.get(key) as T;
    },
    // Never touch the shared store on the server, where requests would share it.
    () => initial,
  );

  const set = useCallback(
    (action: SetStateAction<T>) => {
      const current = values.has(key) ? (values.get(key) as T) : initial;
      const next =
        typeof action === 'function' ? (action as (current: T) => T)(current) : action;
      values.set(key, next);
      changes.emit();
    },
    [key, initial],
  );

  return [value, set];
}
