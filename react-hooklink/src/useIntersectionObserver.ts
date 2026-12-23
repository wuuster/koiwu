import { useEffect, useState } from 'react';
import { useElement } from './useElement';

export interface IntersectionOptions {
  /** The scrolling box to measure against. The screen by default. */
  root?: Element | Document | null;
  rootMargin?: string;
  threshold?: number | number[];
}

/**
 * Whether an element is in view. Put `ref` on the element.
 *
 * const { ref, isIntersecting } = useIntersectionObserver({ threshold: 0.5 });
 *
 * @example
 * ```tsx
 * import { useIntersectionObserver } from '@koiwu/react-hooklink';
 *
 *
 * export function LazyChart() {
 *   const { ref, isIntersecting } = useIntersectionObserver<HTMLDivElement>({ threshold: 0.5 });
 *
 *   return <div ref={ref}>{isIntersecting ? 'Chart' : 'Waiting'}</div>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useIntersectionObserver.md
 */
export function useIntersectionObserver<T extends Element = HTMLElement>(
  options: IntersectionOptions = {},
): {
  ref: (node: T | null) => void;
  isIntersecting: boolean;
  entry: IntersectionObserverEntry | undefined;
} {
  const [element, ref] = useElement<T>();
  const [latest, setLatest] = useState<IntersectionObserverEntry>();
  const { root, rootMargin, threshold = 0 } = options;
  // Compared as text, so an inline array does not restart the observer.
  const thresholds = [threshold].flat().join();

  useEffect(() => {
    if (!element || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver((entries) => setLatest(entries[entries.length - 1]), {
      root,
      rootMargin,
      threshold: thresholds.split(',').map(Number),
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, root, rootMargin, thresholds]);

  // Ignore what was measured for an element that has since been replaced.
  const entry = latest && latest.target === element ? latest : undefined;

  return { ref, isIntersecting: entry?.isIntersecting ?? false, entry };
}
