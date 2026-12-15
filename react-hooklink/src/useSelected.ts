import { useMemo, useSyncExternalStore } from 'react';

// Reuses the last result while the value is unchanged, so a selector that
// builds a new object on each call does not loop.
function memoized<T, R>(
  read: () => T,
  selector: (value: T) => R,
  isEqual: (previous: R, next: R) => boolean,
): () => R {
  let last: { value: T; result: R } | undefined;

  return () => {
    const value = read();
    if (last && Object.is(last.value, value)) return last.result;

    const next = selector(value);
    const result = last && isEqual(last.result, next) ? last.result : next;
    last = { value, result };
    return result;
  };
}

/** Internal: subscribes to the selected part of an external value. */
export function useSelected<T, R>(
  subscribe: (onChange: () => void) => () => void,
  read: () => T,
  selector: (value: T) => R,
  isEqual: (previous: R, next: R) => boolean = Object.is,
  readOnServer: () => T = read,
): R {
  const getSnapshot = useMemo(() => memoized(read, selector, isEqual), [read, selector, isEqual]);
  const getServerSnapshot = useMemo(
    () => memoized(readOnServer, selector, isEqual),
    [readOnServer, selector, isEqual],
  );

  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
