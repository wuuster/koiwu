import { useEffect } from 'react';
import { useEventCallback } from './useEventCallback';

/**
 * Runs `callback` every `delay` milliseconds. Pass `null` to pause.
 *
 * @example
 * ```tsx
 * import { useState } from 'react';
 * import { useBoolean, useInterval } from '@koiwu/react-hooklink';
 *
 * export function Stopwatch() {
 *   const [seconds, setSeconds] = useState(0);
 *   const running = useBoolean(true);
 *   useInterval(() => setSeconds((s) => s + 1), running.value ? 1000 : null);
 *
 *   return <button onClick={running.toggle}>{seconds}s</button>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useInterval.md
 */
export function useInterval(callback: () => void, delay: number | null): void {
  const run = useEventCallback(callback);

  useEffect(() => {
    if (delay === null) return;
    const id = setInterval(run, delay);
    return () => clearInterval(id);
  }, [delay, run]);
}
