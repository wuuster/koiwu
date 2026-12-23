import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';

interface Saved {
  root: string;
  body: string;
  padding: string;
  side: 'Left' | 'Right';
}

// Shared by every lock, so that two open modals do not release each other.
// Created and changed only while a lock is held, never on import.
let locks = 0;
let saved: Saved | undefined;

function lock() {
  if (locks++ > 0) return;

  const root = document.documentElement;
  const { body } = document;

  // A scrollbar that takes room from the page, and the side it takes it from:
  // `clientLeft` includes a scrollbar drawn on the left, as in right-to-left pages.
  const width = window.innerWidth - root.clientWidth;
  const side = root.clientLeft > 0 ? 'Left' : 'Right';
  // With a stable gutter the room is kept after locking, so there is nothing to make up.
  const gutter = getComputedStyle(root).getPropertyValue('scrollbar-gutter');
  const compensate = width > 0 && !gutter.startsWith('stable');
  const padding = `padding${side}` as const;

  saved = { root: root.style.overflow, body: body.style.overflow, padding: body.style[padding], side };
  // The padding is added to the one the page already has, not put in its place.
  if (compensate) body.style[padding] = `${(parseFloat(getComputedStyle(body)[padding]) || 0) + width}px`;
  // `overflow` on the page's root decides whether the viewport scrolls, and
  // the body's counts only when the root leaves it alone, so set both.
  root.style.overflow = 'hidden';
  body.style.overflow = 'hidden';
}

function unlock() {
  if (--locks > 0 || !saved) return;

  document.documentElement.style.overflow = saved.root;
  document.body.style.overflow = saved.body;
  document.body.style[`padding${saved.side}`] = saved.padding;
  saved = undefined;
}

/**
 * Stops the page scrolling while `locked` is `true`, for example behind a modal.
 * Scrolling inside the modal still works. The page keeps its width, so nothing
 * jumps sideways when the scrollbar goes. With several locks open, the page
 * scrolls again only when the last one is released.
 *
 * Meant for pages that scroll top to bottom. How iOS Safari treats it can differ
 * from desktop browsers.
 *
 * @example
 * ```tsx
 * import { useBoolean, useScrollLock } from '@koiwu/react-hooklink';
 *
 * export function Drawer() {
 *   const open = useBoolean();
 *   useScrollLock(open.value);
 *
 *   return (
 *     <>
 *       <button onClick={open.setTrue}>Details</button>
 *       {open.value && (
 *         <aside aria-label="Details">
 *           <button onClick={open.setFalse}>Close</button>
 *         </aside>
 *       )}
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useScrollLock.md
 */
export function useScrollLock(locked = true): void {
  // Before paint, so the page never shows a frame with its scrollbar already gone.
  useIsomorphicLayoutEffect(() => {
    if (!locked) return;
    lock();
    return unlock;
  }, [locked]);
}
