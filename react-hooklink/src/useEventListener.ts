import { useEffect } from 'react';
import { useEventCallback } from './useEventCallback';

/**
 * Adds an event listener and removes it when the component unmounts.
 *
 * Leave `target` out to listen on `window`. Pass `null` while the target does
 * not exist yet, for example the first value from `useElement`.
 *
 * @example
 * ```tsx
 * import { useState } from 'react';
 * import { useElement, useEventListener } from '@koiwu/react-hooklink';
 *
 * export function Status() {
 *   const [online, setOnline] = useState(true);
 *   useEventListener('online', () => setOnline(true));
 *   useEventListener('offline', () => setOnline(false));
 *
 *   const [box, boxRef] = useElement<HTMLDivElement>();
 *   useEventListener('dblclick', () => alert('Double-clicked'), box);
 *
 *   return <div ref={boxRef}>{online ? 'Online' : 'Offline'}</div>;
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useEventListener.md
 */
export function useEventListener<K extends keyof WindowEventMap>(
  type: K,
  handler: (event: WindowEventMap[K]) => void,
  target?: Window | null,
  options?: AddEventListenerOptions,
): void;
export function useEventListener<K extends keyof DocumentEventMap>(
  type: K,
  handler: (event: DocumentEventMap[K]) => void,
  target: Document | null,
  options?: AddEventListenerOptions,
): void;
export function useEventListener<K extends keyof HTMLElementEventMap>(
  type: K,
  handler: (event: HTMLElementEventMap[K]) => void,
  target: HTMLElement | null,
  options?: AddEventListenerOptions,
): void;
export function useEventListener(
  type: string,
  handler: (event: Event) => void,
  target: EventTarget | null | undefined,
  options?: AddEventListenerOptions,
): void;
export function useEventListener(
  type: string,
  handler: (event: never) => void,
  target?: EventTarget | null,
  options: AddEventListenerOptions = {},
): void {
  const listener = useEventCallback(handler as (event: Event) => void);
  // Read the options one by one, so an inline object does not re-subscribe.
  const { capture, passive, once, signal } = options;

  useEffect(() => {
    const node = target === undefined ? window : target;
    if (!node) return;

    const settings = { capture, passive, once, signal };
    node.addEventListener(type, listener, settings);
    return () => node.removeEventListener(type, listener, settings);
  }, [type, target, listener, capture, passive, once, signal]);
}
