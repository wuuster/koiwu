<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# usePersistedState

Like `useLocalStorage`, with a storage of your choice: anything with `getItem`, `setItem` and `removeItem` that works without waiting. Declare it outside the component, or keep it in `useMemo` if it depends on props. A new key or a new storage starts from the initial value passed with it. `window.localStorage` and `window.sessionStorage` passed in are treated as the very ones `useLocalStorage` and `useSessionStorage` use. Keep the provider, and an initial value that is an object, outside the component: written inline, each render makes a new one, so until something is saved the value is a new object on every render.

```tsx
import { usePersistedState, type StorageProvider } from '@koiwu/react-hooklink';


const memory = new Map<string, string>();
const storage: StorageProvider = {
  getItem: (key) => memory.get(key) ?? null,
  setItem: (key, value) => void memory.set(key, value),
  removeItem: (key) => void memory.delete(key),
};

export function Draft() {
  const [draft, setDraft] = usePersistedState('draft', '', { storage });

  return <textarea value={draft} onChange={(event) => setDraft(event.target.value)} />;
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function usePersistedState<T>(key: string, initialValue: T, options?: PersistedStateOptions): StoredState<T>

interface PersistedStateOptions {
    /**
     * Where to keep the value. Defaults to `localStorage`. Declare your own
     * provider outside the component, so it stays the same object.
     */
    storage?: StorageProvider;
}

type StoredState<T> = readonly [T, (action: SetStateAction<T>) => void, () => void]

interface StorageProvider {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
```
