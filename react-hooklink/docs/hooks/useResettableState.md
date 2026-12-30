<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useResettableState

Like `useState`, plus a way back. Returns `[value, setValue, reset]`.

```tsx
import { useResettableState } from '@koiwu/react-hooklink';


export function Search() {
  const [query, setQuery, reset] = useResettableState('');

  return (
    <>
      <input value={query} onChange={(event) => setQuery(event.target.value)} />
      <button onClick={reset}>Clear</button>
    </>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useResettableState<T>(initialValue: T | (() => T), options?: HookOptions): readonly [T, (action: SetStateAction<T>) => void, () => void]

interface HookOptions {
    /** A name for this value in developer tools. */
    label?: string;
}
```
