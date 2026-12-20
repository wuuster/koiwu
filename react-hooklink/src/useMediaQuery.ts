import { useCallback, useSyncExternalStore } from 'react';

/**
 * Whether a CSS media query matches, such as `'(min-width: 768px)'` or
 * `'(prefers-color-scheme: dark)'`. `serverValue` is used during server
 * rendering, where there is no screen to measure.
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useMediaQuery.md
 */
export function useMediaQuery(query: string, serverValue = false): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    [query],
  );

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => serverValue,
  );
}
