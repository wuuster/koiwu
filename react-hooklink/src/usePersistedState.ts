import { useInspectable } from './inspect';
import { local, useStored, type StorageProvider, type StoredState } from './useStored';

export interface PersistedStateOptions {
  /**
   * Where to keep the value. Defaults to `localStorage`. Declare your own
   * provider outside the component, so it stays the same object.
   */
  storage?: StorageProvider;
}

/**
 * Like `useLocalStorage`, with a storage provider of your choice. Components
 * using the same provider and `key` stay in step. Changes made to a custom
 * provider by other code are not noticed.
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/usePersistedState.md
 */
export function usePersistedState<T>(
  key: string,
  initialValue: T,
  options: PersistedStateOptions = {},
): StoredState<T> {
  const stored = useStored(options.storage ?? local, key, initialValue);
  useInspectable('usePersistedState', stored[0], key);
  return stored;
}
