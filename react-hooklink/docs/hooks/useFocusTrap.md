<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useFocusTrap

Keeps Tab and Shift+Tab inside an element while `active` is `true`. Put the returned ref on the container. Focus moves in when it turns on, unless it is already inside (an `autoFocus` field stays focused), and goes back when it turns off. Set `initialFocus` to `'container'` or `false` to start somewhere else, `restoreFocus: false` to leave focus where it ends up, and `returnTo` to name where it goes back to.

It copes with radio groups (only buttons with the same, non-empty `name` are a group), with the focused element being removed or disabled (focus moves to its neighbour), and with traps inside traps: only the newest one acts. Content that a modal opens into another part of the page, such as a select menu, counts as outside unless you mark it `data-hooklink-keep` or name it with `keep`. It does not enter shadow DOM or cross-origin frames, and it treats a positive `tabindex` as `0`. It does not close anything on Escape: use `useKeyStroke`.

```tsx
import { useBoolean, useFocusTrap, useKeyStroke } from '@koiwu/react-hooklink';

export function Invite() {
  const open = useBoolean();
  const ref = useFocusTrap<HTMLDivElement>(open.value);
  useKeyStroke('esc', open.setFalse);

  return (
    <>
      <button onClick={open.setTrue}>Invite</button>
      {open.value && (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="Invite">
          <input aria-label="Email" />
          <button onClick={open.setFalse}>Send</button>
        </div>
      )}
    </>
  );
}
```

Read [Accessibility hooks](../accessibility.md#accessibility) first: it holds what every hook in this group shares.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useFocusTrap<T extends HTMLElement = HTMLElement>(active?: boolean, { initialFocus, restoreFocus, returnTo, keep }?: FocusTrapOptions): (node: T | null) => void

interface FocusTrapOptions {
    /**
     * Where focus goes when the trap turns on: the first element Tab stops on
     * (the default), the container itself, or nowhere (`false`). Focus that is
     * already inside, such as an `autoFocus` element, is left where it is.
     */
    initialFocus?: 'first' | 'container' | false;
    /** Return focus to where it was when the trap turns off. On by default. */
    restoreFocus?: boolean;
    /** Return focus here instead. See `useRestoreFocus`. */
    returnTo?: HTMLElement | null;
    /**
     * A CSS selector for elements outside the container that still count as
     * inside, such as a menu rendered into `body`. Anything marked
     * `data-hooklink-keep` always does.
     */
    keep?: string;
}
```
