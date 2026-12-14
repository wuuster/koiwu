import { useState } from 'react';

/**
 * A callback ref that keeps the DOM node in state, so your component re-renders
 * when the node appears or goes away.
 *
 * const [element, ref] = useElement<HTMLDivElement>();
 * return <div ref={ref} />;
 */
export function useElement<T extends Element = HTMLElement>(): readonly [
  T | null,
  (node: T | null) => void,
] {
  const [element, setElement] = useState<T | null>(null);

  return [element, setElement];
}
