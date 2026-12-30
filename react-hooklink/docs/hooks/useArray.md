<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useArray

State for a list. Returns `items`, `setItems`, `push`, `updateAt`, `removeAt`, `clear` and `reset`.

```tsx
import { useArray } from '@koiwu/react-hooklink';

export function Todos() {
  const { items, push, removeAt } = useArray<string>();

  return (
    <>
      <button onClick={() => push('New task')}>Add</button>
      <ul>
        {items.map((item, i) => (
          <li key={i} onClick={() => removeAt(i)}>
            {item}
          </li>
        ))}
      </ul>
    </>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useArray<T>(initialValue?: T[] | (() => T[]), options?: HookOptions): {
    items: T[];
    setItems: react.Dispatch<react.SetStateAction<T[]>>;
    push: (...added: T[]) => void;
    updateAt: (index: number, item: T) => void;
    removeAt: (index: number) => void;
    clear: () => void;
    reset: () => void;
}

interface HookOptions {
    /** A name for this value in developer tools. */
    label?: string;
}
```
