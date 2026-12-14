import { useCallback, useRef, useState, type SetStateAction } from 'react';

/**
 * Like `useState`, plus a ref that holds the new value as soon as you set it,
 * without waiting for the next render.
 */
export function useStateRef<T>(
  initialValue: T | (() => T),
): readonly [T, (action: SetStateAction<T>) => void, { readonly current: T }] {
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
