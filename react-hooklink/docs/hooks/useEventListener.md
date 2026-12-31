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

Every prop and return value: [api.md](../api.md).
