import { useEffect, useRef, useState } from 'react';

/**
 * Follows `value`, but changes at most once every `interval` milliseconds. The
 * latest value is never lost: it arrives when the interval ends.
 * Pass a primitive or memoized value.
 *
 * @example
 * ```tsx
 * import { useState } from 'react';
 * import { useThrottle } from '@koiwu/react-hooklink';
 *
 *
 * export function Slider() {
 *   const [value, setValue] = useState(0);
 *   const slow = useThrottle(value, 200);
 *
 *   return (
 *     <>
 *       <input type="range" value={value} onChange={(event) => setValue(Number(event.target.value))} />
 *       <p>Sent: {slow}</p>
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useThrottle.md
 */
export function useThrottle<T>(value: T, interval: number): T {
  const [throttled, setThrottled] = useState(() => value);
  const last = useRef({ value, at: -Infinity });

  useEffect(() => {
    if (Object.is(last.current.value, value)) return;

    const wait = Math.max(0, last.current.at + interval - Date.now());
    const id = setTimeout(() => {
      last.current = { value, at: Date.now() };
      setThrottled(() => value);
    }, wait);

    return () => clearTimeout(id);
  }, [value, interval]);

  return throttled;
}
