<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useTimeout

Runs a function once after a delay. Pass `null` to cancel. A new function does not restart the timer.

```tsx
import { useBoolean, useTimeout } from '@koiwu/react-hooklink';

export function Toast() {
  const open = useBoolean(true);
  useTimeout(open.setFalse, open.value ? 3000 : null);

  return open.value ? <p>Saved!</p> : null;
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useTimeout(callback: () => void, delay: number | null): void
```
