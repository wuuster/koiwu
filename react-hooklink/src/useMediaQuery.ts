import { useCallback, useSyncExternalStore } from 'react';

/**
 * Whether a CSS media query matches, such as `'(min-width: 768px)'` or
 * `'(prefers-color-scheme: dark)'`. `serverValue` is used during server
 * rendering, where there is no screen to measure.
 *
 * @example
 * ```tsx
 * import { useMediaQuery } from '@koiwu/react-hooklink';
 *
 * export function Layout() {
 *   const wide = useMediaQuery('(min-width: 768px)');
 *   const dark = useMediaQuery('(prefers-color-scheme: dark)');
 *
 *   return (
 *     <p>
 *       {wide ? 'Wide' : 'Narrow'} screen, {dark ? 'dark' : 'light'} theme
 *     </p>
 *   );
 * }
 * ```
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
