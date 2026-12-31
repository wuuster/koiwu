<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useAnnouncer

Tells screen readers that something changed, such as "3 results" or "Saved", without moving focus. It returns a function that takes the message and, if it cannot wait, `'assertive'`. Messages that arrive close together are all added to the page, in order, and one sent twice is added twice, so a screen reader is offered each of them. What it speaks, and how, is up to the screen reader and its settings. Call it from an event handler or an ordinary effect. A message sent from a `useLayoutEffect` in a component below the hook is lost when React's `<Activity>` shows hidden content again, because that effect runs before the hook's own.

The hidden regions it speaks through are added to the page when the component mounts, so they exist before the first message. Inside a modal, the rest of the page is out of reach of a screen reader: pass the element as `container` (for a native `<dialog>`, the dialog itself), and give that element child elements, not only text. It does nothing on the server.

```tsx
import { useAnnouncer } from '@koiwu/react-hooklink';

export function Save({ save }: { save: () => Promise<void> }) {
  const announce = useAnnouncer();

  return (
    <button
      onClick={() => {
        save().then(
          () => announce('Saved'),
          () => announce('Could not save', 'assertive'),
        );
      }}
    >
      Save
    </button>
  );
}
```

Read [Accessibility hooks](../accessibility.md#accessibility) first: it holds what every hook in this group shares.

Every prop and return value: [api.md](../api.md).
