import { useState } from 'react';

export const resolve = <T>(initialValue: T | (() => T)): T =>
  typeof initialValue === 'function' ? (initialValue as () => T)() : initialValue;

/**
 * Internal: the initial value for a key. It stays the same while the key does,
 * so an inline array or object is not a new value on every render. A new key
 * gets its own, so one key never receives another's.
 */
export function useInitial<T>(initialValue: T | (() => T), key: string): T {
  const [held, setHeld] = useState(() => ({ key, value: resolve(initialValue) }));
  if (held.key === key) return held.value;

  const next = { key, value: resolve(initialValue) };
  setHeld(next);
  return next.value;
}
