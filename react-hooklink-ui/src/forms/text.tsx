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

/**
 * A text input with its label, hint and message. With `form` and `name` it reads and writes that
 * field of a `useForm` form, and renders again only when that field changes.
 *
 * <TextField form={form} name="email" label="Email" type="email" />
 */
export function TextField<T extends object>(props: TextFieldProps<T>) {
  const { form, name, label, hint, error, className, classNames, type = 'text', ...input } = props;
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

export type PasswordFieldProps<T extends object> = Omit<TextFieldProps<T>, 'type'> & {
  /** The name of the button that shows the password. Default: "Show password". */
  showLabel?: string;
};

/** A password input with a button to show what was typed. */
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

/** A multi-line text input with its label, hint and message. */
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
