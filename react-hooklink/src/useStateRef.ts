import { useCallback, useRef, useState, type SetStateAction } from 'react';
import { useInspectable } from './inspect';
import type { HookOptions } from './options';

type StateRef<T> = readonly [T, (action: SetStateAction<T>) => void, { readonly current: T }];

/** Internal: `useStateRef` without reporting, for hooks built on it. */
export function useRefState<T>(initialValue: T | (() => T)): StateRef<T> {
  const [state, setState] = useState(initialValue);
  const ref = useRef(state);

  const set = useCallback((action: SetStateAction<T>) => {
    const next =
      typeof action === 'function' ? (action as (current: T) => T)(ref.current) : action;
    ref.current = next;
    setState(() => next);
  }, []);

  return [state, set, ref];
}

/**
 * Like `useState`, plus a ref that holds the new value as soon as you set it,
 * without waiting for the next render.
 *
 * @example
 * ```tsx
 * import { useStateRef } from '@koiwu/react-hooklink';
 *
 * export function Counter() {
 *   const [count, setCount, countRef] = useStateRef(0);
 *
 *   const add = () => {
 *     setCount(countRef.current + 1);
 *     console.log(countRef.current); // already the new number
 *   };
 *
 *   return <button onClick={add}>{count}</button>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useStateRef.md
 */
export function useStateRef<T>(initialValue: T | (() => T), options?: HookOptions): StateRef<T> {
  const result = useRefState(initialValue);
  useInspectable('useStateRef', result[0], options?.label);
  return result;
}
