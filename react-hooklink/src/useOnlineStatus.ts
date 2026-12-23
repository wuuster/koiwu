import { useSyncExternalStore } from 'react';

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange);
  window.addEventListener('offline', onChange);
  return () => {
    window.removeEventListener('online', onChange);
    window.removeEventListener('offline', onChange);
  };
}

/**
 * Whether the browser believes it is online. `true` can still mean the network
 * leads nowhere. `serverValue` is used during server rendering.
 *
 * @example
 * ```tsx
 * import { useOnlineStatus } from '@koiwu/react-hooklink';
 *
 *
 * export function Offline() {
 *   return useOnlineStatus() ? null : <p>You are offline.</p>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useOnlineStatus.md
 */
export function useOnlineStatus(serverValue = true): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => serverValue,
  );
}
