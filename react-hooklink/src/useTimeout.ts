import { useEffect } from 'react';
import { useEventCallback } from './useEventCallback';

/**
 * Runs `callback` once after `delay` milliseconds. Pass `null` to cancel.
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useTimeout.md
 */
export function useTimeout(callback: () => void, delay: number | null): void {
  const run = useEventCallback(callback);

  useEffect(() => {
    if (delay === null) return;
    const id = setTimeout(run, delay);
    return () => clearTimeout(id);
  }, [delay, run]);
}
