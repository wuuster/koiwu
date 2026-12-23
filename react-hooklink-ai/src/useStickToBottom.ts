import { useCallback, useRef, useState } from 'react';

export interface UseStickToBottom {
  /** Put this on the element that scrolls. */
  ref: (node: HTMLElement | null) => void;
  /** False once the person has scrolled away from the end: offer them a way back. */
  atBottom: boolean;
  scrollToBottom: () => void;
}

export interface StickToBottomOptions {
  /** How close to the end, in pixels, still counts as being there. */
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

  const ref = useCallback(
    (element: HTMLElement | null) => {
      undo.current?.();
      undo.current = null;
      if (!element) return;
      let stuck = true;
      let last = element.scrollTop;
      const near = () => element.scrollHeight - element.scrollTop - element.clientHeight <= threshold;
      const pin = () => {
        if (!stuck) return;
        element.scrollTop = element.scrollHeight;
        last = element.scrollTop;
      };
      const follow = () => {
        stuck = true;
        setAtBottom(true);
        pin();
      };
      // Only moving up lets go: content that grew before this event arrived must not.
      const onScroll = () => {
        if (near()) stuck = true;
        else if (element.scrollTop < last) stuck = false;
        last = element.scrollTop;
        setAtBottom(stuck);
      };
      element.addEventListener('scroll', onScroll, { passive: true });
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
        changes.disconnect();
        cancelAnimationFrame(frame);
        sizes?.disconnect();
        setNode(null);
      };
    },
    [threshold],
  );

  const scrollToBottom = useCallback(() => node?.follow(), [node]);

  return { ref, atBottom, scrollToBottom };
}
