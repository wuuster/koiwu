import { useEffect, useState } from 'react';

const activity = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;

/**
 * `true` once the user has done nothing for `timeout` milliseconds.
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useIdle.md
 */
export function useIdle(timeout = 60_000): boolean {
  const [idle, setIdle] = useState(false);

  useEffect(() => {
    let timer = setTimeout(() => setIdle(true), timeout);
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      timer = setTimeout(() => setIdle(true), timeout);
    };

    for (const type of activity) window.addEventListener(type, wake, { passive: true });
    return () => {
      clearTimeout(timer);
      for (const type of activity) window.removeEventListener(type, wake);
    };
  }, [timeout]);

  return idle;
}
