import { useCallback, useInsertionEffect, useRef } from 'react';

/**
 * Returns a function that never changes identity but always runs the latest
 * `callback`. Call it from event handlers and effects, not during render.
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useEventCallback.md
 */
export function useEventCallback<Args extends unknown[], Result>(
  callback: (...args: Args) => Result,
): (...args: Args) => Result {
  const latest = useRef(callback);

  useInsertionEffect(() => {
    latest.current = callback;
  }, [callback]);

  return useCallback((...args: Args) => latest.current(...args), []);
}
