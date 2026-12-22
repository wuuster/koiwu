import type { MouseEvent, ReactNode } from 'react';
import { cx, type ClassNames } from './shared';

// ---- Pagination ----

/**
 * The page numbers to show: the first and last `boundaries`, the `siblings` on each side of the
 * current page, and `'gap'` where pages are left out. A gap that would hide a single page shows
 * that page instead, so a gap always saves space.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/progress-loading-steps-and-pages.md
 */
export function pageItems(page: number, count: number, siblings = 1, boundaries = 1): (number | 'gap')[] {
  const shown = new Set<number>();
  const add = (from: number, to: number) => {
    for (let n = Math.max(1, from); n <= Math.min(count, to); n++) shown.add(n);
  };
  add(1, boundaries);
  add(count - boundaries + 1, count);
  add(page - siblings, page + siblings);
  const sorted = [...shown].sort((a, b) => a - b);
  const items: (number | 'gap')[] = [];
  sorted.forEach((n, index) => {
    const before = sorted[index - 1];
    if (before !== undefined && n - before === 2) items.push(before + 1);
    else if (before !== undefined && n - before > 2) items.push('gap');
    items.push(n);
  });
  return items;
}

export type PaginationPart = 'root' | 'list' | 'item' | 'link' | 'gap' | 'previous' | 'next';
export interface PaginationProps {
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

/**
 * Page links for a list that has several pages, as a navigation landmark. The current page says so
 * (`aria-current="page"`), Previous and Next stay focusable at the ends so focus is not lost, and
 * nothing is shown when there is a single page.
 *
 * <Pagination page={page} pageCount={20} onPageChange={setPage} />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/progress-loading-steps-and-pages.md
 */
export function Pagination({
  page: requested,
  pageCount,
  onPageChange,
  href,
  siblings = 1,
  boundaries = 1,
  label = 'Pagination',
  previousLabel = 'Previous',
  nextLabel = 'Next',
  pageLabel = (n) => `Page ${n}`,
  className,
  classNames,
}: PaginationProps) {
  if (pageCount < 2) return null;
  const page = Math.min(pageCount, Math.max(1, Math.floor(requested)));

  const link = (target: number, part: PaginationPart, text: ReactNode, name: string | undefined, disabled = false, current = false) => {
    const common = {
      'data-hl-part': part === 'link' ? 'link' : 'link',
      'data-kind': part,
      'aria-current': current ? ('page' as const) : undefined,
      'aria-label': name,
      'aria-disabled': disabled ? true : undefined,
      className: cx(classNames?.link, part !== 'link' && classNames?.[part]),
    };
    const choose = (event: MouseEvent) => {
      if (disabled) return event.preventDefault();
      if (!onPageChange) return;
      // A modified click on a link is the browser's: a new tab, a download.
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
      event.preventDefault();
      onPageChange(target);
    };
    if (href) {
      return (
        <a {...common} href={disabled ? undefined : href(target)} onClick={choose}>
          {text}
        </a>
      );
    }
    return (
      <button {...common} type="button" onClick={choose}>
        {text}
      </button>
    );
  };

  return (
    <nav aria-label={label} data-hl="pagination" className={cx(className, classNames?.root)}>
      <ul data-hl-part="list" className={classNames?.list}>
        <li data-hl-part="item" className={classNames?.item}>
          {link(page - 1, 'previous', <><span aria-hidden="true">‹</span> {previousLabel}</>, undefined, page === 1)}
        </li>
        {pageItems(page, pageCount, siblings, boundaries).map((item, index) =>
          item === 'gap' ? (
            <li key={`gap-${index}`} data-hl-part="item" aria-hidden="true" className={classNames?.item}>
              <span data-hl-part="gap" className={classNames?.gap}>…</span>
            </li>
          ) : (
            <li key={item} data-hl-part="item" className={classNames?.item}>
              {link(item, 'link', item, pageLabel(item), false, item === page)}
            </li>
          ),
        )}
        <li data-hl-part="item" className={classNames?.item}>
          {link(page + 1, 'next', <>{nextLabel} <span aria-hidden="true">›</span></>, undefined, page === pageCount)}
        </li>
      </ul>
    </nav>
  );
}

// ---- Steps ----

export type StepsPart = 'root' | 'list' | 'item' | 'step' | 'marker' | 'text' | 'label' | 'description' | 'status';
export interface StepItem {
  label: ReactNode;
  description?: ReactNode;
}
export interface StepsProps {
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

/**
 * Where a person is in a form or process with steps: an ordered list, with `aria-current="step"`
 * on the current one and "completed" read after each finished step. It pairs with
 * `useMultiStepForm`: `<Steps steps={...} current={wizard.index} />`.
 *
 * <Steps current={1} steps={[{ label: 'Account' }, { label: 'Payment' }, { label: 'Review' }]} />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/progress-loading-steps-and-pages.md
 */
export function Steps({
  steps,
  current,
  onStepChange,
  label = 'Progress',
  completedLabel = 'completed',
  orientation = 'horizontal',
  className,
  classNames,
}: StepsProps) {
  return (
    <nav aria-label={label} data-hl="steps" data-orientation={orientation} className={cx(className, classNames?.root)}>
      <ol data-hl-part="list" className={classNames?.list}>
        {steps.map((step, index) => {
          const state = index < current ? 'complete' : index === current ? 'current' : 'upcoming';
          const content = (
            <>
              <span data-hl-part="marker" aria-hidden="true" className={classNames?.marker}>
                {state === 'complete' ? '✓' : index + 1}
              </span>
              <span data-hl-part="text" className={classNames?.text}>
                <span data-hl-part="label" className={classNames?.label}>
                  {step.label}
                </span>
                {step.description && (
                  <span data-hl-part="description" className={classNames?.description}>
                    {step.description}
                  </span>
                )}
                {state === 'complete' && (
                  <span data-hl-part="status" className={classNames?.status}>
                    {` (${completedLabel})`}
                  </span>
                )}
              </span>
            </>
          );
          return (
            <li key={index} data-hl-part="item" data-state={state} className={classNames?.item}>
              {state === 'complete' && onStepChange ? (
                <button type="button" data-hl-part="step" className={classNames?.step} onClick={() => onStepChange(index)}>
                  {content}
                </button>
              ) : (
                <span data-hl-part="step" aria-current={state === 'current' ? 'step' : undefined} className={classNames?.step}>
                  {content}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
