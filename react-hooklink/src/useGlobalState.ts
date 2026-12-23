import { useCallback, useSyncExternalStore, type SetStateAction } from 'react';
import { globalChanges, readGlobal, useGlobalInitial, writeGlobal } from './globalStore';
import { useInspectable } from './inspect';

/**
 * Like `useState`, but every component using the same `key` shares the value.
 * The first `initialValue` to reach the screen wins, so give each key one initial
 * value and one type.
 * The value lasts until the page is reloaded.
 *
 * @example
 * ```tsx
 * import { useGlobalState } from '@koiwu/react-hooklink';
 *
 * function AddButton() {
 *   const [, setCount] = useGlobalState('cart', 0);
 *   return <button onClick={() => setCount((n) => n + 1)}>Add to cart</button>;
 * }
 *
 * function CartBadge() {
 *   const [count] = useGlobalState('cart', 0);
 *   return <span>{count}</span>;
 * }
 *
 * export function Shop() {
 *   return (
 *     <>
 *       <AddButton />
 *       <CartBadge />
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useGlobalState.md
 */
export function useGlobalState<T>(
  key: string,
  initialValue: T | (() => T),
): readonly [T, (action: SetStateAction<T>) => void] {
  const initial = useGlobalInitial(key, initialValue);

  const value = useSyncExternalStore(
    globalChanges.subscribe,
    () => readGlobal(key, initial),
    // Never touch the shared store on the server, where requests would share it.
    () => initial,
  );

  const set = useCallback(
    (action: SetStateAction<T>) => writeGlobal(key, initial, action),
    [key, initial],
  );

  useInspectable('useGlobalState', value, key);

  return [value, set];
}
