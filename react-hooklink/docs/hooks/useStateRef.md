<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useStateRef

Like `useState`, plus a read-only ref that has the new value as soon as you set it. Returns `[state, setState, ref]`.

```tsx
import { useStateRef } from '@koiwu/react-hooklink';

export function Counter() {
  const [count, setCount, countRef] = useStateRef(0);

  const add = () => {
    setCount(countRef.current + 1);
    console.log(countRef.current); // already the new number
  };

  return <button onClick={add}>{count}</button>;
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useStateRef<T>(initialValue: T | (() => T), options?: HookOptions): StateRef<T>

interface HookOptions {
    /** A name for this value in developer tools. */
    label?: string;
}
```
