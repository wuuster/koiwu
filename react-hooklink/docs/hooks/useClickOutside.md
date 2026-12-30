<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useClickOutside

Calls a function when the user presses outside an element. Put the returned ref on that element, and include the button that opens a menu inside it. Content rendered through a portal counts as outside.

```tsx
import { useBoolean, useClickOutside } from '@koiwu/react-hooklink';

export function Menu() {
  const open = useBoolean();
  const ref = useClickOutside<HTMLDivElement>(open.setFalse);

  return (
    <div ref={ref}>
      <button onClick={open.toggle}>Menu</button>
      {open.value && <p>Settings</p>}
    </div>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useClickOutside<T extends Element = HTMLElement>(handler: (event: PointerEvent) => void): (node: T | null) => void
```
