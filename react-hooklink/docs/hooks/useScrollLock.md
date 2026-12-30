<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useScrollLock

Stops the page scrolling while `locked` is `true` (the default), and keeps it from jumping sideways when the scrollbar goes. Scrolling inside the modal still works. Locks can overlap, and the page unlocks when the last one lets go. It does not support vertical writing modes, and has not been checked on iOS Safari, which handles page scrolling differently.

```tsx
import { useBoolean, useScrollLock } from '@koiwu/react-hooklink';

export function Drawer() {
  const open = useBoolean();
  useScrollLock(open.value);

  return (
    <>
      <button onClick={open.setTrue}>Details</button>
      {open.value && (
        <aside aria-label="Details">
          <button onClick={open.setFalse}>Close</button>
        </aside>
      )}
    </>
  );
}
```

Read [Accessibility hooks](../accessibility.md#accessibility) first: it holds what every hook in this group shares.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useScrollLock(locked?: boolean): void
```
