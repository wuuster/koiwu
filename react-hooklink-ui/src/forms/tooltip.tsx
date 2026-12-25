import { useEventCallback } from '@koiwu/react-hooklink';
import { useEffect, useId, useRef, useState, type FocusEventHandler, type MouseEventHandler, type ReactNode } from 'react';
import { cx, type ClassNames } from './shared';

export type TooltipPart = 'root' | 'popup';

/** What goes on the element that has the tooltip. Spread it first, so your own handlers can follow. */
export interface TooltipTrigger {
  'aria-describedby': string;
  onMouseEnter: MouseEventHandler;
  onMouseLeave: MouseEventHandler;
  onFocus: FocusEventHandler;
  onBlur: FocusEventHandler;
}

export interface TooltipProps {
  /** The text of the tooltip. Keep it short, and put nothing in it that is needed to use the page: a touch screen may not show it in time, or at all. */
  content: ReactNode;
  /** Renders the element that has the tooltip, with what it needs: `{(trigger) => <button {...trigger}>Save</button>}`. */
  children: (trigger: TooltipTrigger) => ReactNode;
  /** Which side of the element. Default `'top'`. There is no collision detection: choose the side with room. */
  placement?: 'top' | 'bottom' | 'start' | 'end';
  /** Milliseconds before a hover shows it. Focus shows it at once. Default 300. */
  delay?: number;
  /** Control it yourself. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  classNames?: ClassNames<TooltipPart>;
}

/**
 * A short description of an element, shown on hover and focus. It follows WCAG 1.4.13: the pointer can
 * move onto the tooltip without it closing, it stays until the pointer or focus leaves, and Escape
 * dismisses it. The element is described by the tooltip (`aria-describedby`), not named by it, so
 * it still needs its own name.
 *
 * <Tooltip content="Save changes">{(trigger) => <button {...trigger}>Save</button>}</Tooltip>
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/tooltip.md
 */
export function Tooltip({ content, children, placement = 'top', delay = 300, open, onOpenChange, className, classNames }: TooltipProps) {
  const id = useId();
  const [own, setOwn] = useState(false);
  const shown = open ?? own;
  const hover = useRef(false);
  const focus = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // These run from events, timers and effects, never during render.
  const set = useEventCallback((next: boolean) => {
    clearTimeout(timer.current);
    setOwn(next);
    onOpenChange?.(next);
  });
  const later = useEventCallback((next: boolean, wait: number) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      // Show if still wanted, hide if no longer wanted.
      if ((hover.current || focus.current) === next) set(next);
    }, wait);
  });
  useEffect(() => () => clearTimeout(timer.current), []);

  // Escape dismisses it, and it stays dismissed until the pointer or focus comes back.
  useEffect(() => {
    if (!shown) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      hover.current = false;
      focus.current = false;
      set(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [shown, set]);

  const enter = useEventCallback(() => {
    hover.current = true;
    if (!shown) later(true, delay);
    else clearTimeout(timer.current);
  });
  const leave = useEventCallback(() => {
    hover.current = false;
    // A moment to move the pointer onto the tooltip itself.
    later(false, 100);
  });
  const focused = useEventCallback(() => {
    focus.current = true;
    if (!shown) set(true);
  });
  const blurred = useEventCallback(() => {
    focus.current = false;
    if (!hover.current) set(false);
  });

  const trigger: TooltipTrigger = { 'aria-describedby': id, onMouseEnter: enter, onMouseLeave: leave, onFocus: focused, onBlur: blurred };

  return (
    <span data-hl="tooltip" data-placement={placement} data-open={shown ? '' : undefined} className={cx(className, classNames?.root)}>
      {children(trigger)}
      <span id={id} role="tooltip" hidden={!shown} data-hl-part="popup" className={classNames?.popup} onMouseEnter={enter} onMouseLeave={leave}>
        {content}
      </span>
    </span>
  );
}
