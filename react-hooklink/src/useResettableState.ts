import { useCallback, useState, type SetStateAction } from 'react';
import { useInspectable } from './inspect';
import type { HookOptions } from './options';

/**
 * Like `useState`, plus a function that restores the initial value.
 *
 * @example
 * ```tsx
 * import { useResettableState } from '@koiwu/react-hooklink';
 *
 *
 * export function Search() {
 *   const [query, setQuery, reset] = useResettableState('');
 *
 *   return (
 *     <>
 *       <input value={query} onChange={(event) => setQuery(event.target.value)} />
 *       <button onClick={reset}>Clear</button>
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useResettableState.md
 */
export function useResettableState<T>(
  initialValue: T | (() => T),
  options?: HookOptions,
): readonly [T, (action: SetStateAction<T>) => void, () => void] {
  const [initial] = useState(initialValue);
  const [state, setState] = useState<T>(() => initial);
  const reset = useCallback(() => setState(() => initial), [initial]);

  useInspectable('useResettableState', state, options?.label);

  return [state, setState, reset];
}
