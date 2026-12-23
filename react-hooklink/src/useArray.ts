import { useCallback, useState } from 'react';
import { useInspectable } from './inspect';
import type { HookOptions } from './options';

/**
 * State for a list, with helpers that never mutate the previous array.
 *
 * @example
 * ```tsx
 * import { useArray } from '@koiwu/react-hooklink';
 *
 * export function Todos() {
 *   const { items, push, removeAt } = useArray<string>();
 *
 *   return (
 *     <>
 *       <button onClick={() => push('New task')}>Add</button>
 *       <ul>
 *         {items.map((item, i) => (
 *           <li key={i} onClick={() => removeAt(i)}>
 *             {item}
 *           </li>
 *         ))}
 *       </ul>
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useArray.md
 */
export function useArray<T>(initialValue: T[] | (() => T[]) = [], options?: HookOptions) {
  const [initial] = useState(initialValue);
  const [items, setItems] = useState(initial);

  const push = useCallback((...added: T[]) => {
    setItems((current) => [...current, ...added]);
  }, []);

  const updateAt = useCallback((index: number, item: T) => {
    setItems((current) => current.map((existing, i) => (i === index ? item : existing)));
  }, []);

  const removeAt = useCallback((index: number) => {
    setItems((current) => current.filter((_, i) => i !== index));
  }, []);

  const clear = useCallback(() => setItems([]), []);
  const reset = useCallback(() => setItems(initial), [initial]);

  useInspectable('useArray', items, options?.label);

  return { items, setItems, push, updateAt, removeAt, clear, reset };
}
