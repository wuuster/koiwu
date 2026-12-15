import { useInspectable } from './inspect';
import { session, useStored, type StoredState } from './useStored';

/** Like `useLocalStorage`, but the value lasts only as long as the browser tab. */
export function useSessionStorage<T>(key: string, initialValue: T): StoredState<T> {
  const stored = useStored(session, key, initialValue);
  useInspectable('useSessionStorage', stored[0], key);
  return stored;
}
