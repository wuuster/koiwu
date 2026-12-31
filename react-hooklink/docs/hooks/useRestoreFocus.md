<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useRestoreFocus

Returns focus to where it was when `active` turned on, once it turns off or the component unmounts, if that element is still on the page. The element is the one the user pressed or that had focus as `active` turned on: a press counts first, because Safari does not focus a button when it is clicked, and that only works if the hook is already mounted when the press happens. Pass `returnTo` when neither is right, such as for a menu opened with a shortcut. `preventScroll` stops the browser scrolling to the element, and `keepMovedFocus` leaves focus alone when the user has already moved it somewhere visible.

```tsx
import { useBoolean, useRestoreFocus } from '@koiwu/react-hooklink';

export function Rename() {
  const open = useBoolean();
  useRestoreFocus(open.value);

  return (
    <>
      <button onClick={open.setTrue}>Rename</button>
      {open.value && (
        <div role="dialog" aria-label="Rename">
          <input aria-label="New name" autoFocus />
          <button onClick={open.setFalse}>Done</button>
        </div>
      )}
    </>
  );
}
```

Read [Accessibility hooks](../accessibility.md#accessibility) first: it holds what every hook in this group shares.

Every prop and return value: [api.md](../api.md).
