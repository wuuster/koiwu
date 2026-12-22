import { useFormState, type Form, type Path } from '@koiwu/react-hooklink';
import { useId, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import { chain, cx, type ClassNames } from './shared';

export type SubmitButtonProps<T extends object> = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'form'> & {
  form: Form<T>;
};

/**
 * The button that submits a form. While the form is submitting it says so (`aria-busy`) and does
 * nothing when pressed, but it stays focusable: a `disabled` button drops the focus the person had.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/errors.md
 */
export function SubmitButton<T extends object>({ form, onClick, className, children, ...button }: SubmitButtonProps<T>) {
  const { submitting } = useFormState(form);
  return (
    <button
      data-hl="submit-button"
      type="submit"
      {...button}
      className={cx(className)}
      aria-busy={submitting ? true : undefined}
      aria-disabled={submitting ? true : undefined}
      data-busy={submitting ? '' : undefined}
      onClick={chain<[MouseEvent<HTMLButtonElement>]>((event) => {
        if (submitting) event.preventDefault();
      }, onClick)}
    >
      {children}
    </button>
  );
}

export type ErrorSummaryPart = 'root' | 'title' | 'list' | 'item' | 'link' | 'formError';
export interface ErrorSummaryProps<T extends object> {
  form: Form<T>;
  /** The heading. Default: "There is a problem". */
  title?: ReactNode;
  /** Names for fields, by path, shown before their messages: `{ email: 'Email' }`. */
  labels?: Readonly<Record<string, string>>;
  /** Heading level, 2 to 6. Default 2. */
  headingLevel?: 2 | 3 | 4 | 5 | 6;
  className?: string;
  classNames?: ClassNames<ErrorSummaryPart>;
}

/**
 * Lists what needs fixing, each message a link that moves focus to its field. It shows only
 * while there is something to fix, and does not take focus: after a failed submit, the form
 * already moves it to the first invalid field.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components/errors.md
 */
export function ErrorSummary<T extends object>({ form, title = 'There is a problem', labels, headingLevel = 2, className, classNames }: ErrorSummaryProps<T>) {
  const { errors, formError } = useFormState(form);
  const headingId = useId();
  const entries = Object.entries(errors);
  if (entries.length === 0 && !formError) return null;
  const Heading = `h${headingLevel}` as const;
  return (
    <section data-hl="error-summary" aria-labelledby={headingId} className={cx(className, classNames?.root)}>
      <Heading id={headingId} data-hl-part="title" className={classNames?.title}>
        {title}
      </Heading>
      {formError && (
        <p data-hl-part="formError" className={classNames?.formError}>
          {formError}
        </p>
      )}
      {entries.length > 0 && (
        <ul data-hl-part="list" className={classNames?.list}>
          {entries.map(([path, message]) => (
            <li key={path} data-hl-part="item" className={classNames?.item}>
              <a
                data-hl-part="link"
                className={classNames?.link}
                href={`#${form.fieldId(path as Path<T>)}`}
                onClick={(event) => {
                  event.preventDefault();
                  form.focus(path as Path<T>);
                }}
              >
                {labels?.[path] ? `${labels[path]}: ${message}` : message}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
