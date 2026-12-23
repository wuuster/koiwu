import { useEffect } from 'react';
import { KEEP } from './marks';
import { tabbable } from './tabbable';
import { useElement } from './useElement';
import { useEventCallback } from './useEventCallback';
import { useRestoreFocus } from './useRestoreFocus';

export interface FocusTrapOptions {
  /**
   * Where focus goes when the trap turns on: the first element Tab stops on
   * (the default), the container itself, or nowhere (`false`). Focus that is
   * already inside, such as an `autoFocus` element, is left where it is.
   */
  initialFocus?: 'first' | 'container' | false;
  /** Return focus to where it was when the trap turns off. On by default. */
  restoreFocus?: boolean;
  /** Return focus here instead. See `useRestoreFocus`. */
  returnTo?: HTMLElement | null;
  /**
   * A CSS selector for elements outside the container that still count as
   * inside, such as a menu rendered into `body`. Anything marked
   * `data-hooklink-keep` always does.
   */
  keep?: string;
}

// The traps that are on, the newest last. Only the newest acts, so a trap opened
// from inside another one pauses it, and gives control back when it closes.
const stack: HTMLElement[] = [];

/**
 * Keeps Tab and Shift+Tab inside an element while `active` is `true`. Put the
 * returned ref on the container. Focus moves in when the trap turns on and
 * returns to where it was when it turns off.
 *
 * It does not close anything on Escape (use `useKeyStroke`) and adds no ARIA
 * attributes: give a dialog its own `role="dialog"` and `aria-modal`. Content
 * rendered through a portal counts as outside unless marked `keep`. For a
 * modal, prefer a native `<dialog>`, or `useInert` together with this.
 *
 * const ref = useFocusTrap<HTMLDivElement>(open);
 * return <div ref={ref} role="dialog" aria-modal="true">...</div>;
 *
 * @example
 * ```tsx
 * import { useBoolean, useFocusTrap, useKeyStroke } from '@koiwu/react-hooklink';
 *
 * export function Invite() {
 *   const open = useBoolean();
 *   const ref = useFocusTrap<HTMLDivElement>(open.value);
 *   useKeyStroke('esc', open.setFalse);
 *
 *   return (
 *     <>
 *       <button onClick={open.setTrue}>Invite</button>
 *       {open.value && (
 *         <div ref={ref} role="dialog" aria-modal="true" aria-label="Invite">
 *           <input aria-label="Email" />
 *           <button onClick={open.setFalse}>Send</button>
 *         </div>
 *       )}
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useFocusTrap.md
 */
export function useFocusTrap<T extends HTMLElement = HTMLElement>(
  active = true,
  { initialFocus = 'first', restoreFocus = true, returnTo, keep }: FocusTrapOptions = {},
): (node: T | null) => void {
  const [container, ref] = useElement<T>();
  // The options are read when they are needed, so changing one never turns the
  // trap off and on again, which would put it back on top of the newer ones.
  const read = useEventCallback(() => ({ initialFocus, keep }));

  // Takes what had focus as the trap turns on, and not once the container is
  // known, which is a render later and after an `autoFocus` element has taken focus.
  useRestoreFocus(active && restoreFocus, { returnTo });

  useEffect(() => {
    if (!active || !container) return;

    stack.push(container);
    const isTop = () => stack[stack.length - 1] === container;
    const within = (node: EventTarget | null) => {
      if (!(node instanceof Node)) return false;
      if (container.contains(node)) return true;
      const { keep } = read();
      const selector = keep ? `${KEEP},${keep}` : KEEP;
      return (node instanceof Element ? node : node.parentElement)?.closest(selector) != null;
    };

    // A container can hold focus only if it can be focused.
    const addedTabIndex = !container.hasAttribute('tabindex');
    if (addedTabIndex) container.setAttribute('tabindex', '-1');

    // Where focus last was, as a position among the Tab stops, so that when that
    // element is removed focus goes to its neighbour and not back to the top.
    let last = 0;
    let focusedInside = false;
    const refocus = () => {
      const stops = tabbable(container);
      focusedInside = false;
      (stops[Math.min(last, stops.length - 1)] ?? container).focus();
    };

    const onFocusIn = (event: FocusEvent) => {
      if (!isTop()) return;
      if (!within(event.target)) return refocus();
      focusedInside = true;
      last = Math.max(0, tabbable(container).indexOf(event.target as HTMLElement));
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !isTop()) return;

      const stops = tabbable(container);
      const first = stops[0];
      const end = stops[stops.length - 1];
      const current = document.activeElement;

      if (!first || !end) {
        event.preventDefault();
        container.focus();
      } else if (!container.contains(current)) {
        // In a kept element, Tab is the browser's to handle. Anywhere else, come back in.
        if (within(current) && current !== document.body) return;
        event.preventDefault();
        (event.shiftKey ? end : first).focus();
      } else if (event.shiftKey && (current === first || current === container)) {
        event.preventDefault();
        end.focus();
      } else if (!event.shiftKey && current === end) {
        event.preventDefault();
        first.focus();
      } else if (current instanceof HTMLInputElement && current.type === 'radio' && !current.name) {
        // Safari does not leave one radio button without a name for the next, as
        // Chrome and Firefox do, so the next stop is found here instead. Only from a
        // radio button that is a stop: one given focus by a script is the browser's.
        const at = stops.indexOf(current);
        const next = at < 0 ? undefined : stops[at + (event.shiftKey ? -1 : 1)];
        if (next) {
          event.preventDefault();
          next.focus();
        }
      }
    };

    // Removing the focused element leaves focus on `body` without any event,
    // and some browsers leave it on an element that has just been disabled.
    let queued = false;
    const observer = new MutationObserver(() => {
      if (queued) return;
      queued = true;
      queueMicrotask(() => {
        queued = false;
        const current = document.activeElement;
        const lost =
          !current ||
          current === document.body ||
          (container.contains(current) &&
            (current.matches(':disabled') || current.closest('[hidden],[inert]') !== null));
        if (isTop() && focusedInside && lost) refocus();
      });
    });
    observer.observe(container, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'hidden', 'inert'],
    });

    document.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('focusin', onFocusIn);

    // Focus that is already inside, such as an `autoFocus` element, stays put.
    if (container.contains(document.activeElement)) {
      focusedInside = true;
      last = Math.max(0, tabbable(container).indexOf(document.activeElement as HTMLElement));
    } else {
      const { initialFocus } = read();
      if (initialFocus === 'first') (tabbable(container)[0] ?? container).focus();
      else if (initialFocus === 'container') container.focus();
    }

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.removeEventListener('focusin', onFocusIn);
      observer.disconnect();
      stack.splice(stack.lastIndexOf(container), 1);
      if (addedTabIndex) container.removeAttribute('tabindex');
    };
  }, [active, container, read]);

  return ref;
}
