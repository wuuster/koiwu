<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useThrottle

Follows a value, but changes at most once per interval. The latest value always arrives. Pass a primitive or memoized value.

```tsx
import { useState } from 'react';
import { useThrottle } from '@koiwu/react-hooklink';


export function Slider() {
  const [value, setValue] = useState(0);
  const slow = useThrottle(value, 200);

  return (
    <>
      <input type="range" value={value} onChange={(event) => setValue(Number(event.target.value))} />
      <p>Sent: {slow}</p>
    </>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useThrottle<T>(value: T, interval: number): T
```
