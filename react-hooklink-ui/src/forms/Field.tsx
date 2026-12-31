import { useId, type ReactNode } from 'react';
import { cx, type ClassNames } from './shared';

export type FieldPart = 'root' | 'label' | 'required' | 'control' | 'hint' | 'error';

/** What goes on the control itself, so that the label, hint and message are tied to it. */
export interface Control {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
}

export interface FieldProps {
  label: ReactNode;
  /** Help that is read with the control. */
  hint?: ReactNode;
  /** The message to show. Leave it out when the value is fine. */
  error?: ReactNode;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  /** The `id` for the control. Default: made for you. */
  id?: string;
  /** The `id` for the message, when something else already refers to it. */
  errorId?: string;
  /** The `id` for the label, when something else (a list of options) is named by it. */
  labelId?: string;
  /**
   * `'control'` (default) labels one control with a `<label>`. `'radiogroup'` and `'group'` label
   * several controls: a `radiogroup` can say it is invalid, a `group` is a `fieldset`.
   */
  kind?: 'control' | 'radiogroup' | 'group';
  /** Put the label beside the control, as for a checkbox. */
  inline?: boolean;
  className?: string;
  classNames?: ClassNames<FieldPart>;
  children: (control: Control) => ReactNode;
}

/**
 * The label, hint and message around a control, wired together. Every component of the package
 * uses it, and you can use it around your own control.
 *
 * <Field label="Nickname" hint="Shown to others">{(control) => <input {...control} />}</Field>
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components.md
 */
export function Field({
  label,
  hint,
  error,
  required,
  disabled,
  readOnly,
  id,
  errorId,
  labelId: givenLabelId,
  kind = 'control',
  inline,
  className,
  classNames,
  children,
}: FieldProps) {
  const made = useId();
  const controlId = id ?? `${made}-control`;
  const labelId = givenLabelId ?? `${made}-label`;
  const hintId = `${made}-hint`;
  const messageId = errorId ?? `${made}-error`;
  const invalid = error !== undefined && error !== null && error !== false && error !== '';
  const describedBy = cx(hint ? hintId : undefined, invalid ? messageId : undefined);

  const control: Control = { id: controlId };
  if (describedBy) control['aria-describedby'] = describedBy;
  if (invalid) control['aria-invalid'] = true;
  if (required) control.required = true;
  if (disabled) control.disabled = true;
  if (readOnly) control.readOnly = true;

  const marker = required ? (
    <span data-hl-part="required" className={classNames?.required} aria-hidden="true">
      {' *'}
    </span>
  ) : null;
  const message = (
    // Always in the page, so that a message that appears is announced.
    <p id={messageId} data-hl-part="error" className={classNames?.error} aria-live="polite">
      {invalid ? error : null}
    </p>
  );
  const help = hint ? (
    <p id={hintId} data-hl-part="hint" className={classNames?.hint}>
      {hint}
    </p>
  ) : null;

  const state = {
    'data-hl': 'field',
    'data-hl-kind': kind,
    'data-hl-layout': inline ? 'inline' : undefined,
    'data-invalid': invalid ? '' : undefined,
    'data-disabled': disabled ? '' : undefined,
    'data-required': required ? '' : undefined,
    'data-readonly': readOnly ? '' : undefined,
    className: cx(className, classNames?.root),
  };

  if (kind === 'group') {
    return (
      <fieldset {...state} aria-describedby={describedBy} disabled={disabled}>
        <legend id={labelId} data-hl-part="label" className={classNames?.label}>
          {label}
          {marker}
        </legend>
        <div data-hl-part="control" className={classNames?.control}>
          {children(control)}
        </div>
        {help}
        {message}
      </fieldset>
    );
  }

  if (kind === 'radiogroup') {
    return (
      <div {...state}>
        <span id={labelId} data-hl-part="label" className={classNames?.label}>
          {label}
          {marker}
        </span>
        <div
          role="radiogroup"
          data-hl-part="control"
          className={classNames?.control}
          aria-labelledby={labelId}
          aria-describedby={describedBy}
          aria-invalid={invalid ? true : undefined}
          aria-required={required ? true : undefined}
        >
          {children(control)}
        </div>
        {help}
        {message}
      </div>
    );
  }

  const labelElement = (
    <label id={givenLabelId} data-hl-part="label" className={classNames?.label} htmlFor={controlId}>
      {label}
      {marker}
    </label>
  );
  const controlElement = (
    <div data-hl-part="control" className={classNames?.control}>
      {children(control)}
    </div>
  );
  return (
    <div {...state}>
      {inline ? (
        <>
          {controlElement}
          {labelElement}
        </>
      ) : (
        <>
          {labelElement}
          {controlElement}
        </>
      )}
      {help}
      {message}
    </div>
  );
}
