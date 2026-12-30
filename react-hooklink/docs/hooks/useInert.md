<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useInert

Makes everything outside an element unreachable by pointer, keyboard and screen reader while `active` is `true`, using the browser's `inert` attribute. Put the returned ref on the modal. Only the content beside it is touched, never what it sits inside.

Elements added behind the modal while it is open are made inert too. A pop-up that the modal opens into another part of the page, such as a menu, needs `data-hooklink-keep` or the `keep` option (a CSS selector) to stay usable; `observe: false` turns the watching off. Live regions made by `useAnnouncer` are always left alone. In a browser without `inert` this does nothing, so pair it with `useFocusTrap`.

```tsx
import { useBoolean, useInert } from '@koiwu/react-hooklink';

export function Panel() {
  const open = useBoolean();
  const ref = useInert<HTMLDivElement>(open.value);

  return (
    <>
      <button onClick={open.setTrue}>Settings</button>
      {open.value && (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="Settings">
          <button onClick={open.setFalse}>Close</button>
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
function useInert<T extends HTMLElement = HTMLElement>(active?: boolean, { keep, observe }?: InertOptions): (node: T | null) => void

interface InertOptions {
    /**
     * A CSS selector for elements to leave alone, such as a pop-up rendered into
     * `body` from inside the modal. Anything marked `data-hooklink-keep`, and the
     * live regions made by `useAnnouncer`, are always left alone.
     */
    keep?: string;
    /**
     * Also make elements that are added behind the container later inert. On by
     * default. Turn it off only if you cannot mark the pop-ups your modal opens.
     */
    observe?: boolean;
}
```
