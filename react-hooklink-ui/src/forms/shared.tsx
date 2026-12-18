import type { FieldOptions, Form, Path, UseField } from '@koiwu/react-hooklink';
import { useField } from '@koiwu/react-hooklink';
import type { ReactNode, Ref, RefCallback } from 'react';

/** Class names to add to the parts of a component, by part name. */
export type ClassNames<Part extends string> = Partial<Record<Part, string>>;

/** Joins class names, leaving out what is empty. */
export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ') || undefined;

/**
 * Where a component gets its value from: a form from `useForm` and the path of a field in it,
 * or neither, and then you pass `value` and `onChange` yourself.
 */
export type Binding<T extends object> = { form: Form<T>; name: Path<T> } | { form?: undefined; name?: string };

/** What a bound component reads from its field. */
export type BoundField = UseField<unknown>;

function Bound<T extends object>({
  form,
  name,
  options,
  render,
}: {
  form: Form<T>;
  name: string;
  options: FieldOptions | undefined;
  render: (field: BoundField) => ReactNode;
}) {
  const field = useField(form, name as Path<T>, options) as BoundField;
  return <>{render(field)}</>;
}

/**
 * Renders `render` with the field of a form, which makes the component render again for that
 * field alone, or with nothing when there is no form. It holds no hooks of its own, so a
 * component can be bound or not without breaking the rules of hooks.
 */
export function withBinding<T extends object>(
  binding: { form?: Form<T> | undefined; name?: string | undefined },
  options: FieldOptions | undefined,
  render: (field: BoundField | undefined) => ReactNode,
): ReactNode {
  if (!binding.form) return render(undefined);
  if (typeof binding.name !== 'string') throw new TypeError('A component bound to a form needs the `name` of a field.');
  return <Bound form={binding.form} name={binding.name} options={options} render={render} />;
}

/** One function that calls each of the handlers it is given, the ones that exist. */
export function chain<A extends unknown[]>(...handlers: (((...args: A) => void) | undefined)[]) {
  return (...args: A) => {
    for (const handler of handlers) handler?.(...args);
  };
}

/** One ref callback for several refs. */
export function mergeRefs<E>(...refs: (Ref<E> | undefined)[]): RefCallback<E> {
  return (element) => {
    for (const ref of refs) {
      if (typeof ref === 'function') ref(element);
      else if (ref) (ref as { current: E | null }).current = element;
    }
  };
}
