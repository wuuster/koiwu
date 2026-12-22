import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  document.addEventListener('visibilitychange', onChange);
  return () => document.removeEventListener('visibilitychange', onChange);
}

/**
 * `false` while the tab is hidden, for example to pause work.
 * `serverValue` is used during server rendering.
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/usePageVisibility.md
 */
export function usePageVisibility(serverValue = true): boolean {
  return useSyncExternalStore(
    subscribe,
    () => document.visibilityState === 'visible',
    () => serverValue,
  );
}
