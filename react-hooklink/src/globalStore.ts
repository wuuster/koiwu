import type { SetStateAction } from 'react';
import { createEmitter } from './createEmitter';
import { useInitial } from './useInitial';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';

// Internal: the store behind `useGlobalState` and `useDerivedState`.
export const globalValues = /* @__PURE__ */ new Map<string, unknown>();
export const globalChanges = /* @__PURE__ */ createEmitter();

/** The value for `key`, or `initial` while nothing is stored. Never writes. */
export function readGlobal<T>(key: string, initial: T): T {
  return globalValues.has(key) ? (globalValues.get(key) as T) : initial;
}

export function writeGlobal<T>(key: string, initial: T, action: SetStateAction<T>): void {
  const current = readGlobal(key, initial);
  const next = typeof action === 'function' ? (action as (current: T) => T)(current) : action;
  globalValues.set(key, next);
  globalChanges.emit();
}

/**
 * The initial value for `key`. It is stored only once a component using it is on
 * screen, so a render that React throws away leaves nothing behind.
 */
export function useGlobalInitial<T>(key: string, initialValue: T | (() => T)): T {
  const initial = useInitial(initialValue, key);

  useIsomorphicLayoutEffect(() => {
    if (globalValues.has(key)) return;
    globalValues.set(key, initial);
    globalChanges.emit();
  }, [key, initial]);

  return initial;
}
