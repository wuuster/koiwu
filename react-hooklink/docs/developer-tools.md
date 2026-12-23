<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Developer tools (experimental)

## Developer tools (experimental)

Hooks that hold a value can report it, as groundwork for Hooklink DevTools. Nothing is collected until something calls `inspector.enable()`.

`inspector.entries()` lists each one's `hook`, `label` and `value`. It only reports: values are copies, so nothing done to them reaches your app. Getters are never run, and they, functions and page elements appear as short names. The same goes for what an Error, a Map or a Set holds. A value that cannot be copied shows as `[unreadable]`. While it is on, those copies hold whatever your hooks do, cookies and saved data included, so call `enable()` only in development. In a production build (`NODE_ENV` is `'production'`) it does nothing.

Saved and shared state is named by its key, and context by its name. Name other values with a `label`:

```tsx
import { useBoolean } from '@koiwu/react-hooklink';

export function Menu() {
  const open = useBoolean(false, { label: 'menu open' });

  return <button onClick={open.toggle}>{open.value ? 'Close' : 'Menu'}</button>;
}
```

`label` works on `useBoolean`, `useObjectState`, `useArray`, `useStateRef`, `useResettableState`, `useStateMachine`, `useAsync` (third argument), `useAsyncReducer` and hooks made with `createReducerHook`. `inspector` and `InspectEntry` may change in any release.
