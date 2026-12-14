import { useCallback, useState } from 'react';

/** A true/false value with helpers to set or flip it. */
export function useBoolean(initialValue: boolean | (() => boolean) = false) {
  const [value, setValue] = useState(initialValue);
  const setTrue = useCallback(() => setValue(true), []);
  const setFalse = useCallback(() => setValue(false), []);
  const toggle = useCallback(() => setValue((current) => !current), []);

  return { value, setValue, setTrue, setFalse, toggle };
}
