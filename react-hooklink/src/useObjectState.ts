import { useCallback, useState } from 'react';
import { useInspectable } from './inspect';
import type { HookOptions } from './options';

export type ObjectUpdate<T> = Partial<T> | ((current: T) => Partial<T>);

/**
 * State for a plain object. Updates are merged into the current value,
 * one level deep.
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useObjectState.md
 */
export function useObjectState<T extends object>(
  initialValue: T | (() => T),
  options?: HookOptions,
) {
  const [initial] = useState(initialValue);
  const [state, setState] = useState(initial);

  const update = useCallback((changes: ObjectUpdate<T>) => {
    setState((current) => ({
      ...current,
      ...(typeof changes === 'function' ? changes(current) : changes),
    }));
  }, []);

  const reset = useCallback(() => setState(() => initial), [initial]);

  useInspectable('useObjectState', state, options?.label);

  return [state, update, reset] as const;
}
