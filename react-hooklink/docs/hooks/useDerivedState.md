<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useDerivedState

Reads something computed from a `useGlobalState` value and re-renders only when that result changes. Returns `[result, setValue]`, where `setValue` replaces the whole value. If the selector builds a new object or array, pass a fourth argument that says when two results are equal.

```tsx
import { useDerivedState } from '@koiwu/react-hooklink';


// Re-renders when the cart becomes empty or stops being empty, not on every item.
export function CartBadge() {
  const [hasItems] = useDerivedState('cart', [], (items: string[]) => items.length > 0);

  return hasItems ? <span>●</span> : null;
}

// Changes the cart without ever re-rendering for it.
export function AddApple() {
  const [, setCart] = useDerivedState('cart', [] as string[], () => null);

  return <button onClick={() => setCart((items) => [...items, 'apple'])}>Add apple</button>;
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useDerivedState<E, R>(key: string, initialValue: [], selector: (value: E[]) => R, isEqual?: (previous: R, next: R) => boolean): readonly [R, (action: SetStateAction<E[]>) => void]
function useDerivedState<T, R>(key: string, initialValue: T | (() => T), selector: (value: T) => R, isEqual?: (previous: R, next: R) => boolean): readonly [R, (action: SetStateAction<T>) => void]
```
