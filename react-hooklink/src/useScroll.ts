import { useCallback, useMemo, useSyncExternalStore } from 'react';

export interface ScrollPosition {
  x: number;
  y: number;
}

// A string snapshot lets React compare positions by value.
function readPosition(target: Element | null | undefined): string {
  if (target === undefined) return `${window.scrollX},${window.scrollY}`;
  return target ? `${target.scrollLeft},${target.scrollTop}` : '0,0';
}

const serverPosition = () => '0,0';

/**
 * The scroll position of the page, or of an element from `useElement`.
 * Updates at most once every `throttleMs` milliseconds while scrolling.
 *
 * @example
 * ```tsx
 * import { useElement, useScroll } from '@koiwu/react-hooklink';
 *
 * export function ScrollInfo() {
 *   const page = useScroll();
 *   const [panel, panelRef] = useElement<HTMLDivElement>();
 *   const inside = useScroll(panel);
 *
 *   return (
 *     <>
 *       <p>
 *         Page: {page.y}px. Panel: {inside.y}px.
 *       </p>
 *       <div ref={panelRef} style={{ height: 100, overflow: 'auto' }}>
 *         <div style={{ height: 500 }} />
 *       </div>
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useScroll.md
 */
export function useScroll(target?: Element | null, throttleMs = 100): ScrollPosition {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const node = target === undefined ? window : target;
      if (!node) return () => {};

      let timer: ReturnType<typeof setTimeout> | undefined;
      const onScroll = () => {
        timer ??= setTimeout(() => {
          timer = undefined;
          onChange();
        }, throttleMs);
      };

      node.addEventListener('scroll', onScroll, { passive: true });
      return () => {
        node.removeEventListener('scroll', onScroll);
        clearTimeout(timer);
      };
    },
    [target, throttleMs],
  );

  const position = useSyncExternalStore(subscribe, () => readPosition(target), serverPosition);

  return useMemo(() => {
    const [x = 0, y = 0] = position.split(',').map(Number);
    return { x, y };
  }, [position]);
}
