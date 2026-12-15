import { useCallback, useMemo, useSyncExternalStore, type SetStateAction } from 'react';
import { createEmitter } from './createEmitter';
import { resolve } from './useInitial';

/** Anywhere text can be kept by key. `localStorage` and `sessionStorage` fit. */
export interface StorageProvider {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** A provider, or a function that opens one only when it is first needed. */
type Source = StorageProvider | (() => StorageProvider);

export type StoredState<T> = readonly [T, (action: SetStateAction<T>) => void, () => void];

// Defined here so that every hook using one of these shares what follows.
export const local = () => window.localStorage;
export const session = () => window.sessionStorage;

const changes = /* @__PURE__ */ createEmitter();
// A change the storage refused to keep (blocked or full), with what it still
// held. A refused removal is kept as `null`. `stored` is left out when the
// storage could not be read at the time.
type Unsaved = { raw: string | null; stored?: string | null };
const unsaved = /* @__PURE__ */ new WeakMap<object, Map<string, Unsaved>>();

const open = (source: Source) => (typeof source === 'function' ? source() : source);

// The function that opens each browser storage found among those passed in.
const known = /* @__PURE__ */ new WeakMap<object, object>();

// What refused changes are kept under. The browser's own storages are known by
// the function that opens them, however they were passed in. That function stays
// the same while the browser refuses access to them, so what was kept in that
// time is found again and cleared by the next successful save or removal.
function identify(source: Source): object {
  if (typeof source === 'function') return source;
  return known.get(source) ?? recognize(source) ?? source;
}

// Each is checked on its own, as one can be refused while the other is not.
function recognize(source: StorageProvider): object | undefined {
  for (const opener of [local, session]) {
    try {
      if (opener() !== source) continue;
    } catch {
      continue; // Refused, so there is nothing to compare with.
    }
    known.set(source, opener);
    // Anything kept before it was known goes with the rest. Where both hold
    // something for a key, the one already filed is kept.
    const early = unsaved.get(source);
    if (early) {
      unsaved.delete(source);
      unsaved.set(opener, new Map([...early, ...(unsaved.get(opener) ?? [])]));
    }
    return opener;
  }
}

function subscribe(onChange: () => void) {
  const unsubscribe = changes.subscribe(onChange);
  // Fires when another tab changes storage.
  window.addEventListener('storage', onChange);
  return () => {
    unsubscribe();
    window.removeEventListener('storage', onChange);
  };
}

// `undefined` when the storage cannot be read, which is not the same as empty.
function load(source: Source, key: string): string | null | undefined {
  try {
    return open(source).getItem(key);
  } catch {
    return undefined;
  }
}

function read(source: Source, key: string): string | null {
  const stored = load(source, key);
  const kept = unsaved.get(identify(source));
  const pending = kept?.get(key);
  if (!pending) return stored ?? null;
  // With nothing to compare, what was not saved is still the newest we know.
  if (stored === undefined) return pending.raw;
  if (pending.stored === undefined) pending.stored = stored;
  if (pending.stored === stored) return pending.raw;
  // Something has been saved since the write that failed, so that is newer.
  kept?.delete(key);
  return stored;
}

function write(source: Source, key: string, raw: string | undefined) {
  const storage = identify(source);
  unsaved.get(storage)?.delete(key);
  try {
    if (raw === undefined) open(source).removeItem(key);
    else open(source).setItem(key, raw);
  } catch {
    const kept = unsaved.get(storage) ?? new Map<string, Unsaved>();
    unsaved.set(storage, kept.set(key, { raw: raw ?? null, stored: load(source, key) }));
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

// The initial value for one storage and key. Another of either starts from the
// value given with it. Nothing is changed while rendering, so a render that React
// throws away leaves no trace. If React ever drops what `useMemo` remembers, the
// value is worked out again from what is passed in.
function useStorageInitial<T>(source: Source, key: string, initialValue: T): T {
  // Read once for each storage and key, as `useState` reads its argument once.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => resolve(initialValue), [source, key]);
}

// Stands for "nothing usable is saved", which `null` cannot, as it can be saved.
const nothing = {};

/** Internal: state kept as JSON in a storage provider. */
export function useStored<T>(source: Source, key: string, initialValue: T): StoredState<T> {
  const initial = useStorageInitial(source, key, initialValue);
  const raw = useSyncExternalStore(subscribe, () => read(source, key), serverRaw);
  // Only what is saved, so it stays the same object whatever the initial value does.
  const saved = useMemo(() => parse<unknown>(raw, nothing), [raw]);
  const value = saved === nothing ? initial : (saved as T);

  const set = useCallback(
    (action: SetStateAction<T>) => {
      const next =
        typeof action === 'function'
          ? (action as (current: T) => T)(parse(read(source, key), initial))
          : action;
      write(source, key, JSON.stringify(next));
    },
    [source, key, initial],
  );

  const remove = useCallback(() => write(source, key, undefined), [source, key]);

  return [value, set, remove];
}
