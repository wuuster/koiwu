import { useEffect, useState } from 'react';
import { useElement } from './useElement';
import type { Size } from './useWindowSize';

/**
 * The size of an element, border included. Put `ref` on the element. Zero until
 * the first measurement.
 *
 * const { ref, width, height } = useElementSize<HTMLDivElement>();
 *
 * @example
 * ```tsx
 * import { useElementSize } from '@koiwu/react-hooklink';
 *
 *
 * export function Panel() {
 *   const { ref, width, height } = useElementSize<HTMLDivElement>();
 *
 *   return (
 *     <div ref={ref}>
 *       {width} × {height}
 *     </div>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useElementSize.md
 */
export function useElementSize<T extends Element = HTMLElement>(): Size & {
  ref: (node: T | null) => void;
} {
  const [element, ref] = useElement<T>();
  const [measured, setMeasured] = useState<Size & { element: T }>();

  useEffect(() => {
    if (!element || typeof ResizeObserver === 'undefined') return;

    const observer = new ResizeObserver((entries) => {
      const entry = entries[entries.length - 1];
      if (!entry) return;

      const box = entry.borderBoxSize?.[0];
      // In vertical writing, "inline" runs down the page.
      const vertical = /^(vertical|sideways)/.test(getComputedStyle(element).writingMode);
      const across = vertical ? 'blockSize' : 'inlineSize';
      const down = vertical ? 'inlineSize' : 'blockSize';
      const width = box ? box[across] : entry.contentRect.width;
      const height = box ? box[down] : entry.contentRect.height;
      setMeasured((current) =>
        current?.element === element && current.width === width && current.height === height
          ? current
          : { element, width, height },
      );
    });
    observer.observe(element, { box: 'border-box' });
    return () => observer.disconnect();
  }, [element]);

  const current = measured && measured.element === element ? measured : undefined;

  return { ref, width: current?.width ?? 0, height: current?.height ?? 0 };
}
