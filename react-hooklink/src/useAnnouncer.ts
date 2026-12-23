import { useRef } from 'react';
import { join, say, type Priority } from './liveRegion';
import { useEventCallback } from './useEventCallback';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';

export interface AnnouncerOptions {
  /**
   * Where to put the live regions. The page's `body` by default. Inside a modal
   * (a native `<dialog>` opened with `showModal()`, or a page made inert), the
   * rest of the page is out of reach of a screen reader, so pass the modal
   * element here. It should have other elements inside it, not only text, which
   * React replaces whole.
   */
  container?: HTMLElement | null;
}

/**
 * Tells screen readers something that changed, such as "3 results" or "Saved",
 * without moving focus. Returns a function that takes the message and, if it
 * cannot wait, `'assertive'`, which interrupts what is being read.
 *
 * The regions it speaks through are hidden, and are made for the first message
 * to find them already there. Messages that come close together are all kept,
 * in order, and a message sent twice is added twice. What a screen reader
 * speaks, and how, is up to the screen reader.
 *
 * const announce = useAnnouncer();
 * announce('3 results');
 *
 * @example
 * ```tsx
 * import { useAnnouncer } from '@koiwu/react-hooklink';
 *
 * export function Save({ save }: { save: () => Promise<void> }) {
 *   const announce = useAnnouncer();
 *
 *   return (
 *     <button
 *       onClick={() => {
 *         save().then(
 *           () => announce('Saved'),
 *           () => announce('Could not save', 'assertive'),
 *         );
 *       }}
 *     >
 *       Save
 *     </button>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useAnnouncer.md
 */
export function useAnnouncer({ container }: AnnouncerOptions = {}): (
  message: string,
  priority?: Priority,
) => void {
  // Live while mounted. From a cleanup to the end of the task it is closing, because
  // the effects of the same commit run again at once, on a change of container and in
  // StrictMode, and an effect below this hook runs before this hook's own. After that
  // it is gone, and anything sent to it, such as by a request that finished late, is
  // dropped: it would make regions that nothing is left to take away.
  const state = useRef<'live' | 'closing' | 'gone'>('live');
  const waiting = useRef<[string, Priority][]>([]);

  // Joined as soon as the container is known, so the regions are in the page
  // before anything is said into them. A layout effect runs before every other
  // effect of the commit, so an effect below this hook, or in content that has been
  // hidden and is shown again, finds the hook live when it speaks.
  useIsomorphicLayoutEffect(() => {
    state.current = 'live';
    const target = container ?? document.body;
    const leave = join(target);
    // The same array every time: it is only ever emptied.
    const queue = waiting.current;
    for (const [message, priority] of queue.splice(0)) say(target, message, priority);

    return () => {
      state.current = 'closing';
      leave();
      queueMicrotask(() => {
        if (state.current !== 'closing') return;
        state.current = 'gone';
        queue.length = 0;
      });
    };
  }, [container]);

  return useEventCallback((message: string, priority: Priority = 'polite') => {
    // Nothing to speak into while rendering on the server.
    if (typeof document === 'undefined' || state.current === 'gone') return;
    if (state.current === 'closing') waiting.current.push([message, priority]);
    else say(container ?? document.body, message, priority);
  });
}
