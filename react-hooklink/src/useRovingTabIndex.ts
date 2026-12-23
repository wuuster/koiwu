import { useEffect, useState, type KeyboardEvent } from 'react';
import { hidden } from './tabbable';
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
 * position: if it goes away or is disabled, the next usable one takes over.
 *
 * const { getContainerProps, getItemProps } = useRovingTabIndex();
 * <div role="toolbar" {...getContainerProps()}>
 *   <button {...getItemProps(0)}>Bold</button>
 *   <button {...getItemProps(1)}>Italic</button>
 * </div>
 *
 * @example
 * ```tsx
 * import { useRovingTabIndex } from '@koiwu/react-hooklink';
 *
 * export function Toolbar() {
 *   const { getContainerProps, getItemProps } = useRovingTabIndex<HTMLDivElement>();
 *
 *   return (
 *     <div role="toolbar" aria-label="Formatting" {...getContainerProps()}>
 *       <button {...getItemProps(0)}>Bold</button>
 *       <button {...getItemProps(1)}>Italic</button>
 *       <button {...getItemProps(2)} disabled>
 *         Underline
 *       </button>
 *     </div>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useRovingTabIndex.md
 */
export function useRovingTabIndex<T extends HTMLElement = HTMLElement>({
  orientation = 'horizontal',
  loop = true,
  initialIndex = 0,
  skipDisabled = false,
}: RovingTabIndexOptions = {}): RovingTabIndex<T> {
  const [activeIndex, setActiveIndex] = useState(initialIndex);
  const [container, ref] = useElement<T>();

  // Read only by the callbacks below, which always see the latest render.
  const usable = (item: HTMLElement) =>
    !item.matches(':disabled') &&
    !hidden(item) &&
    !(skipDisabled && item.getAttribute('aria-disabled') === 'true');

  // Keeps one usable item tabbable, whatever the page does to the list.
  const settle = useEventCallback(() => {
    if (!container) return;
    const items = itemsOf(container);
    const current = items.find((item) => indexOf(item) === activeIndex);
    if (current && usable(current)) return;

    // The next usable item, or the last one before it when there is none after.
    const live = items.filter(usable);
    const next = live.find((item) => indexOf(item) > activeIndex) ?? live[live.length - 1];
    if (next) setActiveIndex(indexOf(next));
  });

  useEffect(() => {
    if (!container) return;
    const observer = new MutationObserver(settle);
    observer.observe(container, {
      childList: true,
      subtree: true,
      attributes: true,
      // What can make an item unusable, or give it another place in the order.
      attributeFilter: ['disabled', 'aria-disabled', 'hidden', 'inert', 'style', 'class', 'data-roving-item'],
    });
    // Items can be hidden by something above the group, and shown again with no change inside it.
    // Each ancestor is watched for the few attributes that do that, and not what is inside it.
    for (let node = container.parentElement; node; node = node.parentElement) {
      observer.observe(node, {
        attributes: true,
        // `disabled` too: a fieldset that is disabled disables everything inside it.
        attributeFilter: ['hidden', 'inert', 'disabled', 'style', 'class'],
      });
    }
    // A style rule can hide items as the window changes size, with no change inside the group.
    window.addEventListener('resize', settle);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', settle);
    };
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

    const { key } = event;
    const across = orientation !== 'vertical';
    const down = orientation !== 'horizontal';
    const rtl = across && getComputedStyle(event.currentTarget).direction === 'rtl';
    const step =
      (key === 'ArrowRight' && across && (rtl ? -1 : 1)) ||
      (key === 'ArrowLeft' && across && (rtl ? 1 : -1)) ||
      (key === 'ArrowDown' && down && 1) ||
      (key === 'ArrowUp' && down && -1) ||
      0;
    if (!step && key !== 'Home' && key !== 'End') return;

    event.preventDefault();
    // The items to try, nearest first. A disabled one is stepped over, and so is
    // the item the key came from, if it is itself not usable.
    const all = itemsOf(event.currentTarget);
    const at = all.indexOf(current);
    const backwards = [...all].reverse();
    const order =
      key === 'Home'
        ? all
        : key === 'End'
          ? backwards
          : step > 0
            ? [...all.slice(at + 1), ...(loop ? all : [])]
            : [...all.slice(0, at).reverse(), ...(loop ? backwards : [])];
    order.find(usable)?.focus();
  });

  // Plain functions: they build new props on every call either way.
  const getContainerProps = () => ({ ref, onKeyDown, 'data-roving-container': '' as const });

  const getItemProps = (index: number) => ({
    tabIndex: index === activeIndex ? (0 as const) : (-1 as const),
    'data-roving-item': index,
    onFocus: () => setActiveIndex(index),
  });

  return { activeIndex, setActiveIndex, getContainerProps, getItemProps };
}
