<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Accessibility hooks

Hooks for focus, announcements, motion and keyboard navigation. They add no ARIA of their own: give a dialog its `role` and `aria-modal`, and a toolbar its `role="toolbar"`.

**For a modal, use a native `<dialog>` opened with `showModal()` first.** The browser traps focus, makes the rest of the page inert, closes on Escape and returns focus. These hooks are for what it does not cover: custom menus, popovers and drawers, code that cannot move to `<dialog>` yet, and the pieces around a dialog, such as announcements and arrow-key navigation.

For a custom modal, combine `useFocusTrap` (which also returns focus when the modal closes), `useInert` and `useScrollLock`. Both of the first two give back a ref, so put them on the same element with one small callback. In a browser without `inert`, the trap still keeps Tab inside.

```tsx
import { useCallback } from 'react';
import {
  useBoolean,
  useFocusTrap,
  useInert,
  useKeyStroke,
  useScrollLock,
} from '@koiwu/react-hooklink';

export function Modal() {
  const open = useBoolean();
  useScrollLock(open.value);
  useKeyStroke('esc', open.setFalse);
  const trap = useFocusTrap<HTMLDivElement>(open.value);
  const inert = useInert<HTMLDivElement>(open.value);
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      trap(node);
      inert(node);
    },
    [trap, inert],
  );

  return (
    <>
      <button onClick={open.setTrue}>Delete</button>
      {open.value && (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="Delete this file?">
          <button onClick={open.setFalse}>Cancel</button>
          <button onClick={open.setFalse}>Delete</button>
        </div>
      )}
    </>
  );
}
```

If one modal can open another, turn the older one's Escape key off while the newer is open, so that Escape closes only the newest: `useKeyStroke('esc', close, { target: covered ? null : undefined })`, where `covered` is `true` while the newer modal is open.
