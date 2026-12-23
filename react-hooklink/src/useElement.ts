import { useState } from 'react';

/**
 * A callback ref that keeps the DOM node in state, so your component re-renders
 * when the node appears or goes away.
 *
 * const [element, ref] = useElement<HTMLDivElement>();
 * return <div ref={ref} />;
 *
 * @example
 * ```tsx
 * import { useEffect } from 'react';
 * import { useBoolean, useElement } from '@koiwu/react-hooklink';
 *
 * export function Rename() {
 *   const editing = useBoolean();
 *   const [input, inputRef] = useElement<HTMLInputElement>();
 *
 *   // Runs when the input appears.
 *   useEffect(() => input?.focus(), [input]);
 *
 *   return editing.value ? <input ref={inputRef} /> : <button onClick={editing.setTrue}>Rename</button>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useElement.md
 */
export function useElement<T extends Element = HTMLElement>(): readonly [
  T | null,
  (node: T | null) => void,
] {
  const [element, setElement] = useState<T | null>(null);

  return [element, setElement];
}
