<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useInterval

Runs a function repeatedly. Pass `null` to pause.

```tsx
import { useState } from 'react';
import { useBoolean, useInterval } from '@koiwu/react-hooklink';

export function Stopwatch() {
  const [seconds, setSeconds] = useState(0);
  const running = useBoolean(true);
  useInterval(() => setSeconds((s) => s + 1), running.value ? 1000 : null);

  return <button onClick={running.toggle}>{seconds}s</button>;
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useInterval(callback: () => void, delay: number | null): void
```
