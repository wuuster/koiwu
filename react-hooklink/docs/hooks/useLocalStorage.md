<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useLocalStorage

Like `useState`, saved in `localStorage` as JSON and kept in step across components and tabs. Returns `[value, setValue, remove]`. The initial value is used when nothing is saved or the saved text is not valid JSON. The shape of saved data is not checked. If the browser refuses a save or a removal, the change stays in memory until something newer is saved, and is lost when the page closes. A refused removal only hides the value on this page: it is still saved in the browser and comes back after a reload, so do not take a cleared screen as proof that something was deleted.

Values come back as JSON leaves them: a `Date` returns as a string, and a `Map` or `Set` as an empty object.

```tsx
import { useLocalStorage } from '@koiwu/react-hooklink';

export function ThemeToggle() {
  const [theme, setTheme, forgetTheme] = useLocalStorage('theme', 'light');

  return (
    <>
      <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>{theme}</button>
      <button onClick={forgetTheme}>Forget</button>
    </>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useLocalStorage<T>(key: string, initialValue: T): StoredState<T>

type StoredState<T> = readonly [T, (action: SetStateAction<T>) => void, () => void]
```
