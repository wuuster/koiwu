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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function pageItems(page: number, count: number, siblings?: number, boundaries?: number): (number | 'gap')[]

function Pagination({ page: requested, pageCount, onPageChange, href, siblings, boundaries, label, previousLabel, nextLabel, pageLabel, className, classNames, }: PaginationProps): react.JSX.Element | null

function ProgressBar({ label, value, max, formatValue, showValue, className, classNames, ...root }: ProgressBarProps): react.JSX.Element

function Skeleton({ shape, lines, label, className, classNames, ...root }: SkeletonProps): react.JSX.Element

function Steps({ steps, current, onStepChange, label, completedLabel, orientation, className, classNames, }: StepsProps): react.JSX.Element

interface PaginationProps {
    /** The current page, counting from 1. */
    page: number;
    pageCount: number;
    /** Called with the page the person chose. */
    onPageChange?: (page: number) => void;
    /** Make each page a link to this address, so pages can be opened in a new tab and followed by search engines. */
    href?: (page: number) => string;
    /** Pages shown on each side of the current one. Default 1. */
    siblings?: number;
    /** Pages always shown at each end. Default 1. */
    boundaries?: number;
    /** The name of the navigation landmark. Default: "Pagination". */
    label?: string;
    previousLabel?: ReactNode;
    nextLabel?: ReactNode;
    /** The name of a page's link, read aloud. Default: "Page 3". */
    pageLabel?: (page: number) => string;
    className?: string;
    classNames?: ClassNames<PaginationPart>;
}

interface ProgressBarProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    /** What is progressing, such as "Uploading photos". Always shown: a bar with no name tells nobody anything. */
    label: ReactNode;
    /** How far along. Leave it out when the end is not known. */
    value?: number;
    /** Default 100. */
    max?: number;
    /** How the progress reads. Default: the percentage. */
    formatValue?: (value: number, max: number) => string;
    /** Show the progress beside the label. Default `true`. */
    showValue?: boolean;
    classNames?: ClassNames<ProgressBarPart>;
}

interface SkeletonProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
    /** `'text'` draws lines (default), `'rect'` one block that fills its width, `'circle'` a round one. */
    shape?: 'text' | 'rect' | 'circle';
    /** How many lines, for `'text'`. Default 3. The last one is shorter. */
    lines?: number;
    /**
     * What a screen reader says when the placeholder appears, such as "Loading comments". Leave it
     * out for a placeholder that is not announced, when something else (an `aria-busy` region) says so.
     */
    label?: string;
    classNames?: ClassNames<SkeletonPart>;
}

interface StepsProps {
    steps: readonly StepItem[];
    /** The step the person is on, counting from 0. Steps before it are complete. */
    current: number;
    /** When given, completed steps become buttons that call it with their index. */
    onStepChange?: (index: number) => void;
    /** The name of the navigation landmark. Default: "Progress". */
    label?: string;
    /** Said after a completed step's name. Default: "completed". */
    completedLabel?: string;
    orientation?: 'horizontal' | 'vertical';
    className?: string;
    classNames?: ClassNames<StepsPart>;
}

type ClassNames<Part extends string> = Partial<Record<Part, string>>

type PaginationPart = 'root' | 'list' | 'item' | 'link' | 'gap' | 'previous' | 'next'

type ProgressBarPart = 'root' | 'header' | 'label' | 'value' | 'bar'

type SkeletonPart = 'root' | 'block' | 'label'

interface StepItem {
    label: ReactNode;
    description?: ReactNode;
}

type StepsPart = 'root' | 'list' | 'item' | 'step' | 'marker' | 'text' | 'label' | 'description' | 'status'
```
