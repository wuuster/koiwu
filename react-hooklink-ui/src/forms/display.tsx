import { useId, type HTMLAttributes, type ReactNode } from 'react';
import { cx, type ClassNames } from './shared';

// ---- ProgressBar ----

export type ProgressBarPart = 'root' | 'header' | 'label' | 'value' | 'bar';
export interface ProgressBarProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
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

/**
 * A progress bar: the native `<progress>` element with a visible name. With no `value` it is
 * indeterminate, and with reduced motion it stops animating.
 *
 * <ProgressBar label="Uploading" value={42} />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/progress-loading-steps-and-pages.md
 */
export function ProgressBar({ label, value, max = 100, formatValue, showValue = true, className, classNames, ...root }: ProgressBarProps) {
  const id = useId();
  const known = typeof value === 'number' && Number.isFinite(value);
  const clamped = known ? Math.min(max, Math.max(0, value)) : undefined;
  const text = clamped === undefined ? undefined : formatValue ? formatValue(clamped, max) : `${Math.round((clamped / max) * 100)}%`;
  return (
    <div {...root} data-hl="progress" data-indeterminate={known ? undefined : ''} className={cx(className, classNames?.root)}>
      <div data-hl-part="header" className={classNames?.header}>
        <label htmlFor={id} data-hl-part="label" className={classNames?.label}>
          {label}
        </label>
        {showValue && text !== undefined && (
          // The bar says its own value, so this is for the eyes only.
          <span data-hl-part="value" aria-hidden="true" className={classNames?.value}>
            {text}
          </span>
        )}
      </div>
      <progress id={id} data-hl-part="bar" className={classNames?.bar} value={clamped} max={max} aria-valuetext={formatValue ? text : undefined}>
        {text}
      </progress>
    </div>
  );
}

// ---- Skeleton ----

export type SkeletonPart = 'root' | 'block' | 'label';
export interface SkeletonProps extends Omit<HTMLAttributes<HTMLDivElement>, 'children'> {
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

/**
 * A grey placeholder shaped like what is coming. It is hidden from screen readers unless you give
 * it a `label`, and holds still with reduced motion. Size it with CSS (`width`, `height`) or with
 * `className`, which keeps the stylesheet free of inline styles.
 *
 * <Skeleton lines={4} label="Loading comments" />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/progress-loading-steps-and-pages.md
 */
export function Skeleton({ shape = 'text', lines = 3, label, className, classNames, ...root }: SkeletonProps) {
  const count = shape === 'text' ? Math.max(1, Math.floor(lines)) : 1;
  const blocks = Array.from({ length: count }, (_, index) => <span key={index} data-hl-part="block" className={classNames?.block} />);
  const announced = label !== undefined;
  return (
    <div
      {...root}
      data-hl="skeleton"
      data-shape={shape}
      role={announced ? 'status' : undefined}
      aria-hidden={announced ? undefined : true}
      className={cx(className, classNames?.root)}
    >
      {announced && (
        <span data-hl-part="label" className={classNames?.label}>
          {label}
        </span>
      )}
      <span aria-hidden="true" data-hl-part="blocks">
        {blocks}
      </span>
    </div>
  );
}
