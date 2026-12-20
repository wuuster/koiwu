import { useState, type ChangeEvent, type FocusEvent, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { Field, type FieldPart } from './Field';
import { chain, mergeRefs, withBinding, type Binding, type BoundField, type ClassNames } from './shared';

/** What every field component takes besides the native props of its control. */
export interface FieldChrome {
  label: ReactNode;
  hint?: ReactNode;
  /** The message to show. With a `form`, the form's own message for the field is used instead. */
  error?: ReactNode;
  className?: string;
}

export type TextFieldPart = FieldPart | 'input';
export type TextFieldProps<T extends object> = FieldChrome &
  Binding<T> &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size'> & {
    type?: 'text' | 'email' | 'tel' | 'url' | 'search' | 'password';
    classNames?: ClassNames<TextFieldPart>;
  };

/** The props of an input that come from the bound field, with the app's own handlers kept. */
function inputProps(field: BoundField | undefined, own: InputHTMLAttributes<HTMLInputElement>, name: string | undefined) {
  return {
    ...own,
    ...field?.props,
    name: field ? field.props.name : name,
    onChange: chain<[ChangeEvent<HTMLInputElement>]>(field?.props.onChange as never, own.onChange),
    onBlur: chain<[FocusEvent<HTMLInputElement>]>(field?.props.onBlur as never, own.onBlur),
    ref: field ? field.props.ref : undefined,
  };
}

type NativeInputProps<T extends object> = FieldChrome &
  Binding<T> &
  Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size'> & {
    type: string;
    classNames?: ClassNames<TextFieldPart> | undefined;
  };

function NativeInput<T extends object>(props: NativeInputProps<T>) {
  const { form, name, label, hint, error, className, classNames, type, ...input } = props;
  return withBinding({ form, name }, undefined, (field) => (
    <Field
      label={label}
      hint={hint}
      error={field ? field.error : error}
      id={field?.props.id ?? input.id}
      errorId={field?.errorProps.id}
      required={input.required}
      disabled={input.disabled}
      readOnly={input.readOnly}
      className={className}
      classNames={classNames}
    >
      {(control) => (
        <input data-hl-part="input" type={type} {...inputProps(field, input, name)} {...control} className={classNames?.input} />
      )}
    </Field>
  ));
}

/**
 * A text input with its label, hint and message. With `form` and `name` it reads and writes that
 * field of a `useForm` form, and renders again only when that field changes.
 *
 * <TextField form={form} name="email" label="Email" type="email" />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components.md
 */
export function TextField<T extends object>({ type = 'text', ...props }: TextFieldProps<T>) {
  return <NativeInput {...props} type={type} />;
}

export type DateFieldProps<T extends object> = Omit<TextFieldProps<T>, 'type' | 'min' | 'max'> & {
  /** Which native picker. Default: `'date'`. */
  type?: 'date' | 'datetime-local' | 'time' | 'month' | 'week';
  /** The earliest value, in the format the value has: `2026-01-31` for a date. */
  min?: string;
  max?: string;
};

/**
 * The browser's own date (or time, month, week) picker, with a label, hint and message. The value is
 * the text the browser gives: `YYYY-MM-DD` for a date, empty when nothing is chosen. It is never a
 * `Date`, so a time zone cannot move it a day.
 *
 * <DateField form={form} name="start" label="Start date" min="2026-01-01" />
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components.md
 */
export function DateField<T extends object>({ type = 'date', ...props }: DateFieldProps<T>) {
  return <NativeInput {...(props as NativeInputProps<T>)} type={type} />;
}

export type PasswordFieldProps<T extends object> = Omit<TextFieldProps<T>, 'type'> & {
  /** The name of the button that shows the password. Default: "Show password". */
  showLabel?: string;
};

/**
 * A password input with a button to show what was typed.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components.md
 */
export function PasswordField<T extends object>({ showLabel = 'Show password', classNames, ...props }: PasswordFieldProps<T>) {
  const [visible, setVisible] = useState(false);
  const { form, name, label, hint, error, className, ...input } = props;
  return withBinding({ form, name }, undefined, (field) => (
    <Field
      label={label}
      hint={hint}
      error={field ? field.error : error}
      id={field?.props.id ?? input.id}
      errorId={field?.errorProps.id}
      required={input.required}
      disabled={input.disabled}
      readOnly={input.readOnly}
      className={className}
      classNames={classNames}
    >
      {(control) => (
        <span data-hl-part="password">
          <input
            data-hl-part="input"
            type={visible ? 'text' : 'password'}
            autoComplete="current-password"
            {...inputProps(field, input, name)}
            {...control}
            className={classNames?.input}
          />
          <button type="button" data-hl-part="toggle" aria-pressed={visible} disabled={input.disabled} onClick={() => setVisible(!visible)}>
            {showLabel}
          </button>
        </span>
      )}
    </Field>
  ));
}

export type TextAreaProps<T extends object> = FieldChrome &
  Binding<T> &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'form' | 'name'> & {
    classNames?: ClassNames<FieldPart | 'textarea'>;
  };

/**
 * A multi-line text input with its label, hint and message.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/components.md
 */
export function TextArea<T extends object>(props: TextAreaProps<T>) {
  const { form, name, label, hint, error, className, classNames, ...input } = props;
  return withBinding({ form, name }, undefined, (field) => (
    <Field
      label={label}
      hint={hint}
      error={field ? field.error : error}
      id={field?.props.id ?? input.id}
      errorId={field?.errorProps.id}
      required={input.required}
      disabled={input.disabled}
      readOnly={input.readOnly}
      className={className}
      classNames={classNames}
    >
      {(control) => (
        <textarea
          data-hl-part="textarea"
          {...input}
          {...field?.props}
          name={field ? field.props.name : name}
          onChange={chain<[ChangeEvent<HTMLTextAreaElement>]>(field?.props.onChange as never, input.onChange)}
          onBlur={chain<[FocusEvent<HTMLTextAreaElement>]>(field?.props.onBlur as never, input.onBlur)}
          ref={mergeRefs(field?.props.ref as never)}
          {...control}
          className={classNames?.textarea}
        />
      )}
    </Field>
  ));
}
