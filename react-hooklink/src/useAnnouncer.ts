import { useEffect, useRef } from 'react';
import { join, say, type Priority } from './liveRegion';
import { useEventCallback } from './useEventCallback';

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
 */
export function useAnnouncer({ container }: AnnouncerOptions = {}): (
  message: string,
  priority?: Priority,
) => void {
  const gone = useRef(false);

  // Joined as soon as the container is known, so the regions are in the page
  // before anything is said into them.
  useEffect(() => {
    gone.current = false;
    const leave = join(container ?? document.body);
    return () => {
      gone.current = true;
      leave();
    };
  }, [container]);

  return useEventCallback((message: string, priority: Priority = 'polite') => {
    // Nothing to speak into while rendering on the server. And a message that comes
    // after the component has gone, from a request that finished late, is dropped:
    // it would make regions that nothing is left to take away.
    if (typeof document !== 'undefined' && !gone.current) say(container ?? document.body, message, priority);
  });
}
