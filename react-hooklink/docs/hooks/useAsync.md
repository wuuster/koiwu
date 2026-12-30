<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useAsync

Runs an async task on mount and again when the dependencies change. An outdated run is aborted through its `signal` and its result ignored. Returns `data`, `error`, `loading` and `reload`.

`data` is cleared when the dependencies change and kept during `reload`. Dependencies must be primitives or memoized values.

```tsx
import { useAsync } from '@koiwu/react-hooklink';

async function loadUser(id: string, signal: AbortSignal) {
  const response = await fetch(`/api/users/${id}`, { signal });
  if (!response.ok) throw new Error(response.statusText);
  return (await response.json()) as { name: string };
}

export function User({ id }: { id: string }) {
  const { data, error, loading, reload } = useAsync((signal) => loadUser(id, signal), [id]);

  if (loading) return <p>Loading…</p>;
  if (error) return <button onClick={reload}>Try again</button>;
  return <p>{data?.name}</p>;
}
```

To have the hooks lint rule check the dependencies of `useAsync`, add it to your ESLint config:

```js
rules: {
  'react-hooks/exhaustive-deps': ['warn', { additionalHooks: '(useAsync)' }],
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useAsync<T>(task: (signal: AbortSignal) => Promise<T>, deps?: DependencyList, options?: HookOptions): AsyncState<T>

interface HookOptions {
    /** A name for this value in developer tools. */
    label?: string;
}

interface AsyncState<T> {
    data: T | undefined;
    error: unknown;
    loading: boolean;
    /** Runs the task again, keeping the current data until it finishes. */
    reload: () => void;
}
```
