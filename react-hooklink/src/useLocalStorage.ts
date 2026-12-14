import { useCallback, useMemo, useState, useSyncExternalStore, type SetStateAction } from 'react';
import { createEmitter } from './createEmitter';

// The annotation lets apps that never use this hook leave it out.
const changes = /* @__PURE__ */ createEmitter();
// Holds values the browser refused to store (storage blocked or full).
const unsaved = new Map<string, string>();

function subscribe(onChange: () => void) {
  const unsubscribe = changes.subscribe(onChange);
  // Fires when another tab changes storage.
  window.addEventListener('storage', onChange);
  return () => {
    unsubscribe();
    window.removeEventListener('storage', onChange);
  };
}

function read(key: string): string | null {
  const pending = unsaved.get(key);
  if (pending !== undefined) return pending;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, raw: string | undefined) {
  unsaved.delete(key);
  try {
    if (raw === undefined) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, raw);
  } catch {
    if (raw !== undefined) unsaved.set(key, raw);
  }
  changes.emit();
}

function parse<T>(raw: string | null, fallback: T): T {
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const serverRaw = () => null;

/**
 * Like `useState`, but saved in `localStorage` as JSON and shared by every
 * component using the same `key`. `initialValue` is used when nothing is saved,
 * the saved text is not valid JSON, or during server rendering. The shape of
 * saved data is not checked.
 */
export function useLocalStorage<T>(
  key: string,
  initialValue: T,
): readonly [T, (action: SetStateAction<T>) => void, () => void] {
  const [initial] = useState(initialValue);
  const raw = useSyncExternalStore(subscribe, () => read(key), serverRaw);
  const value = useMemo(() => parse(raw, initial), [raw, initial]);

  const set = useCallback(
    (action: SetStateAction<T>) => {
      const next =
        typeof action === 'function'
          ? (action as (current: T) => T)(parse(read(key), initial))
          : action;
      write(key, JSON.stringify(next));
    },
    [key, initial],
  );

  const remove = useCallback(() => write(key, undefined), [key]);

  return [value, set, remove];
}
