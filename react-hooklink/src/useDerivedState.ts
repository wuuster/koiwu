import { useCallback, type SetStateAction } from 'react';
import { globalChanges, readGlobal, useGlobalInitial, writeGlobal } from './globalStore';
import { useInspectable } from './inspect';
import { useSelected } from './useSelected';

/**
 * Like `useGlobalState`, but returns something computed from the value, and
 * re-renders only when that result changes. The setter replaces the whole value.
 * Pass `isEqual` if the selector builds a new object or array and you want to
 * compare its contents.
 *
 * const [hasItems, setCart] = useDerivedState('cart', [], (items: string[]) => items.length > 0);
 *
 * @example
 * ```tsx
 * import { useDerivedState } from '@koiwu/react-hooklink';
 *
 *
 * // Re-renders when the cart becomes empty or stops being empty, not on every item.
 * export function CartBadge() {
 *   const [hasItems] = useDerivedState('cart', [], (items: string[]) => items.length > 0);
 *
 *   return hasItems ? <span>●</span> : null;
 * }
 *
 * // Changes the cart without ever re-rendering for it.
 * export function AddApple() {
 *   const [, setCart] = useDerivedState('cart', [] as string[], () => null);
 *
 *   return <button onClick={() => setCart((items) => [...items, 'apple'])}>Add apple</button>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useDerivedState.md
 */
// A bare `[]` would otherwise type the list as `never[]`, so take the item type
// from the selector instead.
export function useDerivedState<E, R>(
  key: string,
  initialValue: [],
  selector: (value: E[]) => R,
  isEqual?: (previous: R, next: R) => boolean,
): readonly [R, (action: SetStateAction<E[]>) => void];
export function useDerivedState<T, R>(
  key: string,
  initialValue: T | (() => T),
  selector: (value: T) => R,
  isEqual?: (previous: R, next: R) => boolean,
): readonly [R, (action: SetStateAction<T>) => void];
export function useDerivedState<T, R>(
  key: string,
  initialValue: T | (() => T),
  selector: (value: T) => R,
  isEqual?: (previous: R, next: R) => boolean,
): readonly [R, (action: SetStateAction<T>) => void] {
  const initial = useGlobalInitial(key, initialValue);
  const read = useCallback(() => readGlobal(key, initial), [key, initial]);
  // Never touch the shared store on the server, where requests would share it.
  const readOnServer = useCallback(() => initial, [initial]);
  const selected = useSelected(globalChanges.subscribe, read, selector, isEqual, readOnServer);

  const set = useCallback(
    (action: SetStateAction<T>) => writeGlobal(key, initial, action),
    [key, initial],
  );

  useInspectable('useDerivedState', selected, key);

  return [selected, set];
}
