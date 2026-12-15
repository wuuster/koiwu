import { useCallback, useEffect, useState, type KeyboardEvent } from 'react';
import { useElement } from './useElement';
import { useEventCallback } from './useEventCallback';

export interface RovingTabIndexOptions {
  /** Which arrow keys move between items. Defaults to `'horizontal'`. */
  orientation?: 'horizontal' | 'vertical' | 'both';
  /** Go from the last item back to the first, and the reverse. On by default. */
  loop?: boolean;
  /** The item that Tab lands on first. Defaults to `0`. */
  initialIndex?: number;
  /**
   * Also skip items marked `aria-disabled="true"`. Off by default, because a
   * menu keeps them in reach so they can be read, while a toolbar usually skips
   * them. An item with the native `disabled` attribute is always skipped.
   */
  skipDisabled?: boolean;
}

export interface RovingTabIndex<T extends HTMLElement> {
  /** The index of the item that Tab lands on. */
  activeIndex: number;
  /** Make another item the one Tab lands on. Does not move focus. */
  setActiveIndex: (index: number) => void;
  /** Props for the element around the items. */
  getContainerProps: () => {
    ref: (node: T | null) => void;
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => void;
    'data-roving-container': '';
  };
  /** Props for the item at `index`. */
  getItemProps: (index: number) => {
    tabIndex: 0 | -1;
    'data-roving-item': number;
    onFocus: () => void;
  };
}

const CONTAINER = '[data-roving-container]';
const ITEM = '[data-roving-item]';
// Inputs whose own keys include the arrows, so a group must leave them alone.
const OWN_ARROWS =
  'textarea,select,[contenteditable]:not([contenteditable="false"]),input:not([type=button],[type=submit],[type=reset],[type=image],[type=checkbox],[type=file],[type=color])';

/** The items that belong to this container, and not to one nested inside it. */
const itemsOf = (container: Element) =>
  [...container.querySelectorAll<HTMLElement>(ITEM)].filter((item) => item.closest(CONTAINER) === container);

const indexOf = (item: HTMLElement) => Number(item.getAttribute('data-roving-item'));

/**
 * One Tab stop for a whole group, with the arrow keys moving between its items:
 * a toolbar, a tab list, a menu. Spread `getContainerProps()` on the element
 * around the items and `getItemProps(index)` on each item.
 *
 * Home and End jump to the ends. Items that are disabled are skipped (see
 * `skipDisabled`), and so is a text field's own use of the arrow keys. In a
 * right-to-left page the horizontal arrows swap. The active item is kept by
 * position: if it goes away or is disabled, the nearest usable one takes over.
 *
 * const { getContainerProps, getItemProps } = useRovingTabIndex();
 * <div role="toolbar" {...getContainerProps()}>
 *   <button {...getItemProps(0)}>Bold</button>
 *   <button {...getItemProps(1)}>Italic</button>
 * </div>
 */
export function useRovingTabIndex<T extends HTMLElement = HTMLElement>({
  orientation = 'horizontal',
  loop = true,
  initialIndex = 0,
  skipDisabled = false,
}: RovingTabIndexOptions = {}): RovingTabIndex<T> {
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [container, ref] = useElement<T>();

  const usable = useEventCallback(
    (item: HTMLElement) =>
      !item.matches(':disabled') &&
      item.closest('[hidden],[inert]') === null &&
      !(skipDisabled && item.getAttribute('aria-disabled') === 'true'),
  );

  // Keeps one usable item tabbable, whatever the page does to the list.
  const settle = useEventCallback(() => {
    if (!container) return;
    const items = itemsOf(container).filter(usable);
    if (items.length === 0 || items.some((item) => indexOf(item) === activeIndex)) return;

    // The nearest one, the later of two when they are equally near.
    const distance = (item: HTMLElement) => Math.abs(indexOf(item) - activeIndex);
    const nearest = items.reduce((best, item) =>
      distance(item) < distance(best) || (distance(item) === distance(best) && indexOf(item) > indexOf(best))
        ? item
        : best,
    );
    setActiveIndex(indexOf(nearest));
  });

  useEffect(() => {
    if (!container) return;
    const observer = new MutationObserver(settle);
    observer.observe(container, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['disabled', 'aria-disabled', 'hidden', 'inert'],
    });
    return () => observer.disconnect();
  }, [container, settle]);

  // Also when the active item is changed, in case it was set to one that cannot be used.
  useEffect(settle, [settle, container, activeIndex, skipDisabled]);

  const onKeyDown = useEventCallback((event: KeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const current = target.closest<HTMLElement>(ITEM);
    // Only the innermost group acts, and what is typing leaves its keys alone.
    if (
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      !current ||
      current.closest(CONTAINER) !== event.currentTarget ||
      target.closest(OWN_ARROWS)
    ) {
      return;
    }

    const across = orientation !== 'vertical';
    const down = orientation !== 'horizontal';
    const reversed = across && getComputedStyle(event.currentTarget).direction === 'rtl';
    const step =
      (event.key === 'ArrowRight' && across && (reversed ? -1 : 1)) ||
      (event.key === 'ArrowLeft' && across && (reversed ? 1 : -1)) ||
      (event.key === 'ArrowDown' && down && 1) ||
      (event.key === 'ArrowUp' && down && -1) ||
      0;
    const edge = event.key === 'Home' ? 'first' : event.key === 'End' ? 'last' : undefined;
    if (!step && !edge) return;

    event.preventDefault();
    const items = itemsOf(event.currentTarget).filter(usable);
    if (items.length === 0) return;

    let next: HTMLElement | undefined;
    if (edge) {
      next = edge === 'first' ? items[0] : items[items.length - 1];
    } else {
      // Counted among the usable items, so a disabled one is stepped over, and
      // from an item that is itself not usable, the one beyond it in that direction.
      const all = itemsOf(event.currentTarget);
      const position = all.indexOf(current);
      const ahead = (step > 0 ? all.slice(position + 1) : all.slice(0, position).reverse()).filter(usable);
      next = ahead[0] ?? (loop ? (step > 0 ? items[0] : items[items.length - 1]) : undefined);
    }
    next?.focus();
  });

  const getContainerProps = useCallback(
    () => ({ ref, onKeyDown, 'data-roving-container': '' as const }),
    [ref, onKeyDown],
  );

  const getItemProps = useCallback(
    (index: number) => ({
      tabIndex: index === activeIndex ? (0 as const) : (-1 as const),
      'data-roving-item': index,
      onFocus: () => setActiveIndex(index),
    }),
    [activeIndex],
  );

  return { activeIndex, setActiveIndex, getContainerProps, getItemProps };
}
