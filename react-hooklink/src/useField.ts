import { useSyncExternalStore } from 'react';
import type { Path, PathValue } from './formPath';
import { errorId, fieldProps, type FieldOptions, type FieldProps, type Form } from './useForm';

export interface UseField<Value> {
  value: Value;
  /** The current message for this field, if it has one. */
  error: string | undefined;
  /** Whether the field has lost focus at least once. */
  touched: boolean;
  /** Whether the value differs from the initial value. */
  dirty: boolean;
  setValue: (value: Value) => void;
  /** Marks the field as touched and checks it, as leaving it does. */
  blur: () => void;
  /** Props to spread on a native input, select or textarea. */
  props: FieldProps;
  /** Spread on the element that shows the message; the input's `aria-describedby` points at it. */
  errorProps: { id: string; 'aria-live': 'polite' };
}

/**
 * One field of a form. The component that calls it renders again when this field's value,
 * message or touched state changes, and not for any other field.
 *
 * const email = useField(form, 'email');
 * <input type="email" {...email.props} />
 *
 * @example
 * ```tsx
 * import { useField, type Form } from '@koiwu/react-hooklink';
 *
 * type Profile = { name: string; city: string };
 *
 * export function TextInput({ form, name, label }: { form: Form<Profile>; name: 'name' | 'city'; label: string }) {
 *   const field = useField(form, name);
 *
 *   return (
 *     <label>
 *       {label}
 *       <input {...field.props} />
 *       <span {...field.errorProps}>{field.error}</span>
 *     </label>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useField.md
 */
export function useField<Input extends object, P extends Path<Input>>(
  form: Form<Input>,
  path: P,
  options?: FieldOptions,
): UseField<PathValue<Input, P>> {
  const { store, idBase } = form;
  const version = () => store.fieldVersion(path);
  useSyncExternalStore(store.subscribe, version, version);

  return {
    value: store.getValue(path) as PathValue<Input, P>,
    error: store.getError(path),
    touched: store.isTouched(path),
    dirty: store.isDirty(path),
    setValue: (value) => store.setValue(path, value),
    blur: () => store.blur(path),
    props: fieldProps({ store, idBase }, path, options),
    errorProps: { id: errorId(idBase, path), 'aria-live': 'polite' },
  };
}
