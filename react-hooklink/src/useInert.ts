import { useRef } from 'react';
import { KEEP, LIVE } from './marks';
import { useElement } from './useElement';
import { useEventCallback } from './useEventCallback';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';

export interface InertOptions {
  /**
   * A CSS selector for elements to leave alone, such as a pop-up rendered into
   * `body` from inside the modal. Anything marked `data-hooklink-keep`, and the
   * live regions made by `useAnnouncer`, are always left alone.
   */
  keep?: string;
  /**
   * Also make elements that are added behind the container later inert. On by
   * default. Turn it off only if you cannot mark the pop-ups your modal opens.
   */
  observe?: boolean;
}

interface Layer {
  container: HTMLElement;
  keep: string;
  observe: boolean;
}

// The modals that are open, the newest last. Only the newest decides what is
// inert: everything outside it, which includes the modals under it.
const layers: Layer[] = [];
// The elements this hook made inert, so that it never lets go of one the page made.
const held = /* @__PURE__ */ new Set<Element>();
let observer: MutationObserver | undefined;

const SKIPPED = ['SCRIPT', 'STYLE', 'LINK', 'TEMPLATE', 'NOSCRIPT'];

function apply() {
  const top = layers[layers.length - 1];
  const wanted = new Set<Element>();
  const parents: Element[] = [];
  const skip = [KEEP, LIVE, top?.keep].filter(Boolean).join(',');

  // From the container up to `body`, everything that is not on the way is outside it.
  for (let node: HTMLElement | null = top?.container ?? null; node && node !== document.body; ) {
    const parent: HTMLElement | null = node.parentElement;
    if (!parent) break;
    parents.push(parent);
    for (const sibling of parent.children) {
      if (sibling !== node && !SKIPPED.includes(sibling.tagName) && !sibling.matches(skip)) {
        wanted.add(sibling);
      }
    }
    node = parent;
  }

  for (const element of held) {
    if (wanted.has(element)) continue;
    element.removeAttribute('inert');
    held.delete(element);
  }
  for (const element of wanted) {
    // Already inert and not by us: the page's own, left as it is.
    if (held.has(element) || element.hasAttribute('inert')) continue;
    element.setAttribute('inert', '');
    held.add(element);
  }

  observer?.disconnect();
  if (top?.observe) {
    observer ??= new MutationObserver(apply);
    for (const parent of parents) observer.observe(parent, { childList: true });
  }
}

/**
 * Makes everything outside an element non-interactive, and hidden from screen
 * readers, while `active` is `true`, using the browser's `inert` attribute.
 * Put the returned ref on the modal. Nothing the modal sits inside is touched,
 * only the content beside it.
 *
 * Something added to the page while the modal is open is made inert too. A
 * pop-up that the modal opens into `body`, such as a menu, is one of those:
 * mark it `data-hooklink-keep`, or name it with `keep`. In a browser without
 * `inert` this does nothing, so pair it with `useFocusTrap`.
 *
 * const ref = useInert<HTMLDivElement>(open);
 * return <div ref={ref} role="dialog" aria-modal="true">...</div>;
 *
 * @example
 * ```tsx
 * import { useBoolean, useInert } from '@koiwu/react-hooklink';
 *
 * export function Panel() {
 *   const open = useBoolean();
 *   const ref = useInert<HTMLDivElement>(open.value);
 *
 *   return (
 *     <>
 *       <button onClick={open.setTrue}>Settings</button>
 *       {open.value && (
 *         <div ref={ref} role="dialog" aria-modal="true" aria-label="Settings">
 *           <button onClick={open.setFalse}>Close</button>
 *         </div>
 *       )}
 *     </>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useInert.md
 */
export function useInert<T extends HTMLElement = HTMLElement>(
  active = true,
  { keep = '', observe = true }: InertOptions = {},
): (node: T | null) => void {
  const [container, ref] = useElement<T>();
  const layer = useRef<Layer | null>(null);
  const read = useEventCallback((): InertOptions => ({ keep, observe }));

  // Before paint and before other effects, so that a modal's own focus is not
  // taken from it by something that was made inert a moment later.
  useIsomorphicLayoutEffect(() => {
    if (!active || !container) return;

    const mine: Layer = { container, keep: read().keep ?? '', observe: read().observe ?? true };
    layer.current = mine;
    layers.push(mine);
    apply();

    return () => {
      layer.current = null;
      layers.splice(layers.indexOf(mine), 1);
      apply();
    };
  }, [active, container, read]);

  // A change of options updates the layer where it is. Taking it off and putting
  // it back would make it the newest, over a modal that was opened after it.
  useIsomorphicLayoutEffect(() => {
    const mine = layer.current;
    if (!mine || (mine.keep === keep && mine.observe === observe)) return;
    mine.keep = keep;
    mine.observe = observe;
    apply();
  }, [keep, observe]);

  return ref;
}
