import { useElement } from './useElement';
import { useEventListener } from './useEventListener';

/**
 * Calls `handler` when the user presses outside an element. Put the returned
 * ref on that element. Include the button that opens a menu inside it, or the
 * same press closes and reopens the menu. Content rendered through a portal
 * counts as outside.
 *
 * @example
 * ```tsx
 * import { useBoolean, useClickOutside } from '@koiwu/react-hooklink';
 *
 * export function Menu() {
 *   const open = useBoolean();
 *   const ref = useClickOutside<HTMLDivElement>(open.setFalse);
 *
 *   return (
 *     <div ref={ref}>
 *       <button onClick={open.toggle}>Menu</button>
 *       {open.value && <p>Settings</p>}
 *     </div>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useClickOutside.md
 */
export function useClickOutside<T extends Element = HTMLElement>(
  handler: (event: PointerEvent) => void,
): (node: T | null) => void {
  const [element, ref] = useElement<T>();

  useEventListener(
    'pointerdown',
    (event) => {
      if (element && !event.composedPath().includes(element)) handler(event);
    },
    element ? document : null,
    // Capture, so a child that stops propagation elsewhere cannot hide the press.
    { capture: true },
  );

  return ref;
}
