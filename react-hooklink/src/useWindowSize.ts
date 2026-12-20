import { useMemo, useSyncExternalStore } from 'react';

export interface Size {
  width: number;
  height: number;
}

function subscribe(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

// A string snapshot lets React compare sizes by value.
const read = () => `${window.innerWidth},${window.innerHeight}`;
const readOnServer = () => '0,0';

/**
 * The size of the window in pixels. Zero during server rendering.
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useWindowSize.md
 */
export function useWindowSize(): Size {
  const size = useSyncExternalStore(subscribe, read, readOnServer);

  return useMemo(() => {
    const [width = 0, height = 0] = size.split(',').map(Number);
    return { width, height };
  }, [size]);
}
