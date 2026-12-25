import { useEffect, useCallback, useRef, useState } from 'react';

export interface UseStickToBottom {
  /** Put this on the element that scrolls. */
  ref: (node: HTMLElement | null) => void;
  /** False once the person has scrolled away from the end: offer them a way back. */
  atBottom: boolean;
  scrollToBottom: () => void;
}

export interface StickToBottomOptions {
  /** How close to the end, in pixels, still counts as returning to it when scrolling down. */
  threshold?: number;
}

/**
 * Keeps a scrolling element at its end while content grows, until the person scrolls up to read, and
 * again once they return to the end. It never animates, so nothing moves on its own.
 *
 * @see node_modules/@koiwu/react-hooklink-ai/docs/use-stick-to-bottom.md
 */
export function useStickToBottom({ threshold = 24 }: StickToBottomOptions = {}): UseStickToBottom {
  const [atBottom, setAtBottom] = useState(true);
  const [node, setNode] = useState<{ element: HTMLElement; follow: () => void } | null>(null);

  // React 18 does not run a cleanup returned from a ref: it calls the ref again, with null.
  const undo = useRef<(() => void) | null>(null);
  // Read through a ref, so changing it does not set the element up again and pull the reader to the end.
  const limit = useRef(threshold);
  useEffect(() => {
    limit.current = threshold;
  });

  const ref = useCallback(
    (element: HTMLElement | null) => {
      undo.current?.();
      undo.current = null;
      if (!element) return;
      let stuck = true;
      let last = element.scrollTop;
      const pin = () => {
        if (!stuck) return;
        // The reader may have moved before the browser reported it: look before pulling them back.
        if (element.scrollTop < last - 1 && element.scrollHeight - element.scrollTop - element.clientHeight >= 2) {
          stuck = false;
          setAtBottom(false);
          return;
        }
        element.scrollTop = element.scrollHeight;
        last = element.scrollTop;
      };
      const follow = () => {
        stuck = true;
        setAtBottom(true);
        last = element.scrollTop;
        pin();
      };
      // Any move up lets go, however small: trackpads and smooth keyboard scrolling start with a few pixels,
      // and pulling those back would hold the reader at the end for as long as text arrives. Content that
      // grew before this event arrived is not a move, and content that shrank leaves no distance to the end.
      const onScroll = () => {
        const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
        if (distance < 2) stuck = true;
        else if (element.scrollTop < last) stuck = false;
        else if (element.scrollTop > last && distance <= limit.current) stuck = true;
        last = element.scrollTop;
        setAtBottom(stuck);
      };
      element.addEventListener('scroll', onScroll, { passive: true });
      // An animated scroll can be cancelled by the next jump to the end before it has moved at all, so the
      // wheel and the keys that go up let go by themselves.
      const leave = () => {
        // Already at the top, or nothing to scroll: the list cannot move up.
        if (element.scrollHeight <= element.clientHeight || element.scrollTop <= 0) return;
        stuck = false;
        setAtBottom(false);
      };
      // A box inside the list that can still scroll up, such as a code block, takes the wheel itself.
      const taken = (target: EventTarget | null) => {
        for (let inner = target instanceof Element ? target : null; inner && inner !== element; inner = inner.parentElement) {
          if (inner.scrollTop > 0 && inner.scrollHeight > inner.clientHeight) return true;
        }
        return false;
      };
      const onWheel = (event: WheelEvent) => {
        // A sideways swipe drifts a pixel or two upwards: that is not leaving the end.
        if (event.deltaY >= 0 || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
        if (!taken(event.target)) leave();
      };
      const onKey = (event: KeyboardEvent) => {
        // Only on the list itself: in a field or button inside it these keys do something else.
        if (event.target === element && (event.key === 'ArrowUp' || event.key === 'PageUp' || event.key === 'Home')) leave();
      };
      element.addEventListener('wheel', onWheel, { passive: true });
      element.addEventListener('keydown', onKey);
      const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(pin);
      sizes?.observe(element);
      for (const child of element.children) sizes?.observe(child);
      // Streamed text changes many times between two paints, so the end is found once per frame, and only
      // what was added is looked at: a long conversation costs no more per token than a short one.
      let frame = 0;
      const changes = new MutationObserver((records) => {
        for (const record of records) {
          if (record.target !== element) continue;
          for (const added of record.addedNodes) if (added instanceof Element) sizes?.observe(added);
        }
        frame ||= requestAnimationFrame(() => {
          frame = 0;
          pin();
        });
      });
      changes.observe(element, { childList: true, subtree: true, characterData: true });
      pin();
      setNode({ element, follow });
      undo.current = () => {
        element.removeEventListener('scroll', onScroll);
        element.removeEventListener('wheel', onWheel);
        element.removeEventListener('keydown', onKey);
        changes.disconnect();
        cancelAnimationFrame(frame);
        sizes?.disconnect();
        setNode(null);
      };
    },
    [],
  );

  const scrollToBottom = useCallback(() => node?.follow(), [node]);

  return { ref, atBottom, scrollToBottom };
}
