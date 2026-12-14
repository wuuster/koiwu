import { useCallback, useState } from 'react';

export type ObjectUpdate<T> = Partial<T> | ((current: T) => Partial<T>);

/**
 * State for a plain object. Updates are merged into the current value,
 * one level deep.
 */
export function useObjectState<T extends object>(initialValue: T | (() => T)) {
  const [initial] = useState(initialValue);
  const [state, setState] = useState(initial);

  const update = useCallback((changes: ObjectUpdate<T>) => {
    setState((current) => ({
      ...current,
      ...(typeof changes === 'function' ? changes(current) : changes),
    }));
  }, []);

  const reset = useCallback(() => setState(() => initial), [initial]);

  return [state, update, reset] as const;
}
