import { useEffect, useInsertionEffect, useRef } from 'react';
import { FOCUSABLE } from './tabbable';
import { useEventCallback } from './useEventCallback';

export interface RestoreFocusOptions {
  /** Do not scroll the page when focus returns. */
  preventScroll?: boolean;
  /** Return focus here, whatever had it. For when the opener is not the focused element. */
  returnTo?: HTMLElement | null;
  /**
   * Leave focus alone if the user already moved it somewhere else that is
   * still on the page, for example by clicking another field to close a menu.
   */
  keepMovedFocus?: boolean;
}

// The element the latest press or click landed on. A browser may not focus a
// button when it is clicked (Safari does not), so this can know what opened
// something when the focused element cannot. It is forgotten when the task ends.
let opener: HTMLElement | undefined;
let watching = 0;
const events = ['pointerdown', 'click', 'keydown'] as const;

function remember(event: Event) {
  const found = event.target instanceof Element ? event.target.closest<HTMLElement>(FOCUSABLE) : null;
  opener = found ?? undefined;
  setTimeout(() => {
    if (opener === found) opener = undefined;
  });
}

function watch() {
  if (watching++ === 0) for (const type of events) document.addEventListener(type, remember, true);
  return () => {
    if (--watching === 0) for (const type of events) document.removeEventListener(type, remember, true);
  };
}

// What to come back to: what was just pressed, else what has focus.
function capture(): HTMLElement | null {
  const { activeElement } = document;
  const focused =
    activeElement instanceof HTMLElement && activeElement !== document.body ? activeElement : null;
  return opener?.isConnected ? opener : focused;
}

/**
 * While `active` is `true`, remembers what had focus when it turned on, and
 * returns focus there when it turns off or the component unmounts, if that
 * element is still on the page. Pair it with whatever moves focus into a modal
 * or menu. `useFocusTrap` already does.
 *
 * What had focus is taken at the moment of the commit that turns `active` on,
 * before React gives focus to an `autoFocus` element. A press or click seen
 * while the hook is mounted counts first, since a browser may not focus a
 * clicked button. Pass `returnTo` when none of that finds the right element.
 *
 * @example
 * ```tsx
 * import { useBoolean, useRestoreFocus } from '@koiwu/react-hooklink';
 *
 * export function Rename() {
 *   const open = useBoolean();
 *   useRestoreFocus(open.value);
 *
 *   return (
 *     <>
 *       <button onClick={open.setTrue}>Rename</button>
 *       {open.value && (
 *         <div role="dialog" aria-label="Rename">
 *           <input aria-label="New name" autoFocus />
 *           <button onClick={open.setFalse}>Done</button>
 *         </div>
 *       )}
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useRestoreFocus.md
 */
export function useRestoreFocus(active = true, options: RestoreFocusOptions = {}): void {
  const origin = useRef<HTMLElement | null>(null);
  const generation = useRef(0);
  const read = useEventCallback(() => options);

  useEffect(watch, []);

  // An insertion effect runs before every layout effect, and so before React
  // focuses an `autoFocus` element. It reads the page, and changes nothing.
  // Each time `active` turns on is a new opening, with an origin of its own: an
  // earlier one that never got restored, because this came first, is not kept.
  useInsertionEffect(() => {
    if (active) origin.current = capture();
  }, [active]);

  useEffect(() => {
    if (!active) return;
    // Any restore still waiting belongs to an earlier opening, so cancel it.
    const mine = ++generation.current;

    return () => {
      // After the rest of the cleanup, so that what was inert can take focus again.
      queueMicrotask(() => {
        // The latest count on purpose: opening again bumps it, and cancels this restore.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        if (generation.current !== mine) return;
        const { returnTo, preventScroll, keepMovedFocus } = read();
        const target = returnTo ?? origin.current;
        origin.current = null;
        if (!target?.isConnected) return;

        const { activeElement } = document;
        const moved =
          activeElement instanceof HTMLElement &&
          activeElement !== document.body &&
          activeElement.getClientRects().length > 0;
        if (keepMovedFocus && moved) return;

        target.focus({ preventScroll });
      });
    };
  }, [active, read]);
}
