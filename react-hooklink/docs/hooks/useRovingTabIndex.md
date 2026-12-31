<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useRovingTabIndex

One Tab stop for a group, with the arrow keys moving between its items: a toolbar, a tab list or a menu. Spread `getContainerProps()` on the element around the items and `getItemProps(index)` on each item. It returns those two, and `activeIndex` and `setActiveIndex`.

Options are `orientation` (`'horizontal'` by default, `'vertical'` or `'both'`), `loop` (on), `initialIndex` and `skipDisabled`. Home and End jump to the ends, and in a right-to-left page the horizontal arrows swap. A native `disabled` item, and one that is hidden (with `hidden`, `inert` or CSS such as `display: none`), is always skipped. An item marked `aria-disabled="true"` stays reachable, as a menu needs, unless you set `skipDisabled`, as a toolbar usually wants. The arrow keys are left alone inside text fields, selects and editable elements. The active item is tracked by its index: if it is removed, disabled or hidden, the next usable one takes over, so one item always stays tabbable. Give items the indices you pass to `getItemProps`, and keep them in the order they appear.

```tsx
import { useRovingTabIndex } from '@koiwu/react-hooklink';

export function Toolbar() {
  const { getContainerProps, getItemProps } = useRovingTabIndex<HTMLDivElement>();

  return (
    <div role="toolbar" aria-label="Formatting" {...getContainerProps()}>
      <button {...getItemProps(0)}>Bold</button>
      <button {...getItemProps(1)}>Italic</button>
      <button {...getItemProps(2)} disabled>
        Underline
      </button>
    </div>
  );
}
```

Read [Accessibility hooks](../accessibility.md#accessibility) first: it holds what every hook in this group shares.

Every prop and return value: [api.md](../api.md).
