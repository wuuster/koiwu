import { useSyncExternalStore } from 'react';
import type { Path, PathValue } from './formPath';
import type { Form } from './useForm';

export interface FieldArrayItem {
  /** Stays with the item when the list is reordered. Use it as the React `key`. */
  key: string;
  index: number;
}

export interface FieldArray<Item> {
  items: readonly FieldArrayItem[];
  length: number;
  append: (item: Item) => void;
  prepend: (item: Item) => void;
  insert: (index: number, item: Item) => void;
  remove: (index: number) => void;
  move: (from: number, to: number) => void;
  swap: (a: number, b: number) => void;
  /** Replaces the whole list. The new items are new items: their messages and keys start over. */
  replace: (items: readonly Item[]) => void;
}

type ListPaths<Input> = { [P in Path<Input>]: PathValue<Input, P> extends readonly unknown[] | undefined ? P : never }[Path<Input>];
type ItemOf<List> = NonNullable<List> extends readonly (infer Item)[] ? Item : never;

/**
 * A list of items in a form, such as payments. Each item keeps a stable `key`, so a message
 * stays with its item when the list is reordered or an earlier item is removed.
 *
 * const payments = useFieldArray(form, 'payments');
 *
 * @example
 * ```tsx
 * import { useFieldArray, useForm } from '@koiwu/react-hooklink';
 *
 * type Invoice = { payments: { amount: string }[] };
 *
 * export function Payments() {
 *   const form = useForm<Invoice>({ initialValues: { payments: [{ amount: '' }] } });
 *   const payments = useFieldArray(form, 'payments');
 *
 *   return (
 *     <form {...form.formProps}>
 *       {payments.items.map((item) => (
 *         <div key={item.key}>
 *           <input aria-label={`Payment ${item.index + 1}`} {...form.field(`payments.${item.index}.amount`)} />
 *           <button type="button" onClick={() => payments.remove(item.index)}>
 *             Remove
 *           </button>
 *         </div>
 *       ))}
 *       <button type="button" onClick={() => payments.append({ amount: '' })}>
 *         Add a payment
 *       </button>
 *     </form>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useFieldArray.md
 */
export function useFieldArray<Input extends object, P extends ListPaths<Input>>(
  form: Form<Input>,
  path: P,
): FieldArray<ItemOf<PathValue<Input, P>>> {
  const { store } = form;
  const version = () => store.valueVersion(path);
  useSyncExternalStore(store.subscribe, version, version);

  const keys = store.keysOf(path);
  return {
    items: keys.map((key, index) => ({ key, index })),
    length: keys.length,
    append: (item) => store.append(path, item),
    prepend: (item) => store.prepend(path, item),
    insert: (index, item) => store.insert(path, index, item),
    remove: (index) => store.remove(path, index),
    move: (from, to) => store.move(path, from, to),
    swap: (a, b) => store.swap(path, a, b),
    replace: (items) => store.replace(path, items),
  };
}
