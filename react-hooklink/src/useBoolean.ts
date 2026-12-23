import { useCallback, useState } from 'react';
import { useInspectable } from './inspect';
import type { HookOptions } from './options';

/**
 * A true/false value with helpers to set or flip it.
 *
 * @example
 * ```tsx
 * import { useBoolean } from '@koiwu/react-hooklink';
 *
 * export function Details() {
 *   const open = useBoolean();
 *
 *   return (
 *     <>
 *       <button onClick={open.toggle}>Details</button>
 *       {open.value && <p>Here they are.</p>}
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useBoolean.md
 */
export function useBoolean(
  initialValue: boolean | (() => boolean) = false,
  options?: HookOptions,
) {
  const [value, setValue] = useState(initialValue);
  const setTrue = useCallback(() => setValue(true), []);
  const setFalse = useCallback(() => setValue(false), []);
  const toggle = useCallback(() => setValue((current) => !current), []);

  useInspectable('useBoolean', value, options?.label);

  return { value, setValue, setTrue, setFalse, toggle };
}
