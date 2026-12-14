import { useEffect } from 'react';
import { useEventCallback } from './useEventCallback';

/** Runs `callback` every `delay` milliseconds. Pass `null` to pause. */
export function useInterval(callback: () => void, delay: number | null): void {
  const run = useEventCallback(callback);

  useEffect(() => {
    if (delay === null) return;
    const id = setInterval(run, delay);
    return () => clearInterval(id);
  }, [delay, run]);
}
