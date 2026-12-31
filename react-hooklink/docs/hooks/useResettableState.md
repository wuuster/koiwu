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

Every prop and return value: [api.md](../api.md).
