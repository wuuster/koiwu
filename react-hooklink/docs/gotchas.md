# Gotchas

Mistakes that compile and look right. Each one has bitten a real app or a coding agent.

## Values that never settle

`useDebounce`, `useThrottle` and `usePrevious` compare with `Object.is`, and `useAsync` reads its dependency list the way `useEffect` does. A new object or array on every render is a new value every time: a debounced object never arrives, and `usePrevious` and `useAsync` re-render until React stops them with "Too many re-renders". Pass a primitive, or a value from `useMemo` or state.

## Refs read while rendering

Hooks that return an object with a `ref` (`useElementSize`, `useIntersectionObserver`, `useFocusVisible`) want it taken out as you call them: `const { ref, width } = useElementSize()`. Writing `size.ref` in JSX reads a property of the object while rendering, which React's `react-hooks/refs` lint rule reports.

`useFocusTrap`, `useInert` and `useClickOutside` return the ref itself. To put two of them on one element, call both from one callback:

```tsx
import { useCallback } from 'react';
import { useFocusTrap, useInert } from '@koiwu/react-hooklink';

export function Panel({ open }: { open: boolean }) {
  const trap = useFocusTrap<HTMLDivElement>(open);
  const inert = useInert<HTMLDivElement>(open);
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      trap(node);
      inert(node);
    },
    [trap, inert],
  );
  return open ? <div ref={ref} role="dialog" aria-modal="true" aria-label="Panel" /> : null;
}
```

## Saved state is JSON

`useLocalStorage`, `useSessionStorage` and `usePersistedState` store `JSON.stringify(value)` and read back `JSON.parse`. A `Date` comes back as a string, and a `Map` or `Set` as `{}`. The shape of saved data is not checked, so an old version of your app's data can come back: validate it if that matters. A saved string is stored with its quotes (`"dark"`), so code that reads `localStorage` directly sees `"dark"`, not `dark`.

## The first initial value wins

`useGlobalState(key, initial)` keeps one value per key for the page. The first component to reach the screen decides the initial value, so give each key one initial value and one type everywhere.

## Server rendering

Nothing in this package reads `window` while rendering, but your own code next to it might. Use the hooks instead of `typeof window` checks in render: those give a different first render on the server and in the browser, and React reports a hydration mismatch. Browser values have a stand-in on the server (see [Server rendering](server-rendering.md)): `useMediaQuery` returns its second argument, so pass the answer you want the server to render.

With React Server Components, these hooks run in client components only. Add `'use client'` at the top of the file that calls them.

## Modals

- A native `<dialog>` opened with `showModal()` does focus, inertness, Escape and focus return for you. Use it when you can.
- `useFocusTrap` keeps Tab inside and returns focus when `active` turns off. It does not close on Escape: add `useKeyStroke('esc', close)`.
- `useInert` only touches what is beside the modal, never what it sits inside. Render the modal next to the page content (or in a portal), not deep inside it.
- None of the hooks add ARIA. The element needs `role="dialog"`, `aria-modal="true"` and a name.

## Announcements

`useAnnouncer` adds its hidden live regions when the component mounts, so they exist before the first message, which is what makes screen readers read it. A live region you add yourself at the same moment as its text is often not read at all. Call the function from an event handler or an ordinary effect, not during render.

## Forms

- `form.field(path)` gives `name`, `id`, `value`, `onChange`, `onBlur`, a `ref` and, while there is a message, `aria-invalid` and `aria-describedby`. Spread all of it, and spread `form.errorProps(path)` on the element that shows the message, or the message is not tied to the input.
- A failed submit focuses the first invalid field only if its input got the `ref` from `form.field`.
- Rules for every item of a list use `*`: `fields: { 'lines.*.amount': { validate } }`.
- Use `item.key` from `useFieldArray` as the React `key`. The index moves when an item is removed, and the item's messages go with its key.
- `onSubmit` receives the schema's output type when you pass a schema; fields hold its input type.
- `useDirtyState().markClean(value)` takes the value that was saved. Do not pass `markClean` straight to `onClick`: it would get the event.

## Auto-save

`useAutoSave` does not save on the first render, never runs two saves at once, and does not retry a failed save by itself: the next change, or `flush()`, tries again.

## The inspector

`inspector.enable()` starts copying the values your hooks hold, cookies and saved data included. Nothing is collected before it is called. Call it only in development builds, behind a check your bundler removes from production (`import.meta.env.DEV` in Vite).
