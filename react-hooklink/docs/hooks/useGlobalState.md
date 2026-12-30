<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useGlobalState

Like `useState`, shared by every component that uses the same key. The first initial value to reach the screen wins, so give each key one initial value and one type. The value lasts until the page reloads.

```tsx
import { useGlobalState } from '@koiwu/react-hooklink';

function AddButton() {
  const [, setCount] = useGlobalState('cart', 0);
  return <button onClick={() => setCount((n) => n + 1)}>Add to cart</button>;
}

function CartBadge() {
  const [count] = useGlobalState('cart', 0);
  return <span>{count}</span>;
}

export function Shop() {
  return (
    <>
      <AddButton />
      <CartBadge />
    </>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useGlobalState<T>(key: string, initialValue: T | (() => T)): readonly [T, (action: SetStateAction<T>) => void]
```
