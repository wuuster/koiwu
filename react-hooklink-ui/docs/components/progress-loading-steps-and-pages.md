<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Progress, loading, steps and pages

```tsx
import { Pagination, ProgressBar, Skeleton, Steps } from '@koiwu/react-hooklink-ui/forms';

export function Status({ page, onPage }: { page: number; onPage: (page: number) => void }) {
  return (
    <>
      <ProgressBar label="Uploading" value={42} />
      <ProgressBar label="Preparing" />
      <Skeleton lines={3} label="Loading comments" />
      <Steps steps={[{ label: 'Account' }, { label: 'Payment', description: 'Card or invoice' }, { label: 'Review' }]} current={1} />
      <Pagination page={page} pageCount={20} onPageChange={onPage} href={(n) => `?page=${n}`} />
    </>
  );
}
```

- **`ProgressBar`** is a `<progress>` with a visible `<label>`. With no `value` it is indeterminate: it slides, or
  shows stripes when motion is reduced. `formatValue(value, max)` sets what is shown and read ("42 of 100 files").
- **`Skeleton`** is hidden from assistive technology, so a screen reader does not read blank blocks. Give it a
  `label` and it becomes a `role="status"` that says so ("Loading comments"). The pulse stops when motion is reduced.
- **`Steps`** is a `<nav>` with an ordered list; the current step has `aria-current="step"`, and a completed step
  says "completed" after its name. With `onStepChange`, completed steps are buttons that go back.
- **`Pagination`** is a `<nav>`. With `href` each page is a real link, so it can open in a new tab and be followed
  by a search engine; plain clicks call `onPageChange` instead of navigating, and Ctrl, Cmd and middle clicks are left
  to the browser. Without `href` the pages are buttons. The current page has `aria-current="page"`. Previous at the
  first page and Next at the last use `aria-disabled` and stay focusable, so focus is not lost when the last
  page is reached. It renders nothing when there are fewer than two pages. `pageItems(page, count, siblings, boundaries)`
  is exported if you want the list of pages for your own markup.

Every prop and return value: [api.md](../api.md).
