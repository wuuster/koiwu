<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useEventListener

Adds an event listener and removes it for you. Leave the target out to listen on `window`, or pass an element from `useElement`. A `null` target means "not there yet". A fourth argument takes the usual `addEventListener` options, `signal` included.

```tsx
import { useState } from 'react';
import { useElement, useEventListener } from '@koiwu/react-hooklink';

export function Status() {
  const [online, setOnline] = useState(true);
  useEventListener('online', () => setOnline(true));
  useEventListener('offline', () => setOnline(false));

  const [box, boxRef] = useElement<HTMLDivElement>();
  useEventListener('dblclick', () => alert('Double-clicked'), box);

  return <div ref={boxRef}>{online ? 'Online' : 'Offline'}</div>;
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useEventListener<K extends keyof WindowEventMap>(type: K, handler: (event: WindowEventMap[K]) => void, target?: Window | null, options?: AddEventListenerOptions): void
function useEventListener<K extends keyof DocumentEventMap>(type: K, handler: (event: DocumentEventMap[K]) => void, target: Document | null, options?: AddEventListenerOptions): void
function useEventListener<K extends keyof HTMLElementEventMap>(type: K, handler: (event: HTMLElementEventMap[K]) => void, target: HTMLElement | null, options?: AddEventListenerOptions): void
function useEventListener(type: string, handler: (event: Event) => void, target: EventTarget | null | undefined, options?: AddEventListenerOptions): void
```
