import { useEffect, useState } from 'react';
import { useElement } from './useElement';
import { useEventCallback } from './useEventCallback';
import { useEventListener } from './useEventListener';

/**
 * Whether the browser would show a focus indicator on an element right now,
 * for the cases CSS `:focus-visible` cannot reach: showing a hint, scrolling
 * the element into view, or drawing a ring of your own.
 *
 * This is the browser's decision, not a guess: after a click a button is
 * focused but not focus-visible, a text field always is, and a key press while
 * an element has focus makes it so. It reads `:focus-visible` itself when the
 * element gains focus and when a key is pressed, and is `false` on blur. If
 * the browser cannot evaluate that selector, it answers `true`, because showing
 * a ring that was not needed is better than hiding one that was.
 *
 * Only the element itself counts, not the elements inside it.
 *
 * const { ref, focusVisible } = useFocusVisible<HTMLButtonElement>();
 * return <button ref={ref}>{focusVisible ? 'Press Enter' : 'Save'}</button>;
 *
 * @example
 * ```tsx
 * import { useFocusVisible } from '@koiwu/react-hooklink';
 *
 * export function Save() {
 *   const { ref, focusVisible } = useFocusVisible<HTMLButtonElement>();
 *
 *   return <button ref={ref}>{focusVisible ? 'Save (press Enter)' : 'Save'}</button>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useFocusVisible.md
 */
export function useFocusVisible<T extends HTMLElement = HTMLElement>(): {
  ref: (node: T | null) => void;
  focusVisible: boolean;
} {
  const [element, ref] = useElement<T>();
  const [focusVisible, setFocusVisible] = useState(false);

  const read = useEventCallback(() => {
    try {
      setFocusVisible(element?.matches(':focus-visible') ?? false);
    } catch {
      // An engine without the selector.
      setFocusVisible(true);
    }
  });

  useEventListener('focus', read, element);
  useEventListener('keydown', read, element);
  useEventListener('blur', () => setFocusVisible(false), element);

  // An element that took focus before it was listened to, such as with `autoFocus`.
  useEffect(() => {
    if (element && element.ownerDocument.activeElement === element) read();
    // The node can leave the page while focused, without a blur.
    return () => setFocusVisible(false);
  }, [element, read]);

  return { ref, focusVisible };
}
