<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useFieldArray

A list of items, such as payments. Each item has a `key` that stays with it when the list is reordered, so use that as the React `key`. Messages follow their items: remove the first payment and the message for the second stays with the second.

```tsx
import { useFieldArray, useForm } from '@koiwu/react-hooklink';

type Invoice = { payments: { amount: string }[] };

export function Payments() {
  const form = useForm<Invoice>({ initialValues: { payments: [{ amount: '' }] } });
  const payments = useFieldArray(form, 'payments');

  return (
    <form {...form.formProps}>
      {payments.items.map((item) => (
        <div key={item.key}>
          <input aria-label={`Payment ${item.index + 1}`} {...form.field(`payments.${item.index}.amount`)} />
          <button type="button" onClick={() => payments.remove(item.index)}>
            Remove
          </button>
        </div>
      ))}
      <button type="button" onClick={() => payments.append({ amount: '' })}>
        Add a payment
      </button>
    </form>
  );
}
```

It also has `prepend`, `insert`, `move`, `swap` and `replace`. Replacing a list gives its items new keys and new messages.

Read [Forms hooks](../forms.md#forms) first: it holds what every hook in this group shares.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useFieldArray<Input extends object, P extends ListPaths<Input>>(form: Form<Input>, path: P): FieldArray<ItemOf<PathValue<Input, P>>>

interface Form<Input extends object> {
    /** The messages by field path, such as `errors['payments.0.amount']`. */
    readonly errors: Readonly<Record<string, string>>;
    readonly submitting: boolean;
    readonly submitCount: number;
    /** A message about the form as a whole. */
    readonly formError: string | undefined;
    /** What `onSubmit` threw, if it threw. */
    readonly submitError: unknown;
    /** Server messages left out because their fields changed after the submit. */
    readonly droppedErrors: number;
    /** Spread on the `<form>`. */
    readonly formProps: {
        onSubmit: (event?: FormEvent) => void;
        noValidate: true;
    };
    /**
     * Props for an input. The component that calls this renders again when the fields it
     * reads change, so use `useField` in a small component for large forms.
     */
    field: <P extends Path<Input>>(path: P, options?: FieldOptions) => FieldProps;
    /** Spread on the element that shows the field's message. It is the target of the input's `aria-describedby`. */
    errorProps: (path: Path<Input>) => ErrorProps;
    getValues: () => Input;
    getValue: <P extends Path<Input>>(path: P) => PathValue<Input, P>;
    setValue: <P extends Path<Input>>(path: P, value: PathValue<Input, P>) => void;
    setError: (path: Path<Input>, message: string | undefined) => void;
    /** Checks the given fields, or all of them, and focuses the first invalid one. Resolves to whether all passed. */
    validate: (paths?: readonly Path<Input>[]) => Promise<boolean>;
    /** Checks everything, then calls `onSubmit`. One submit runs at a time. Resolves to whether it went through. */
    submit: () => Promise<boolean>;
    reset: (values?: Input) => void;
    resetField: (path: Path<Input>) => void;
    focus: (path: Path<Input>) => boolean;
    /** The `id` of the input that `field(path)` gives, for a label's `htmlFor` or a link to the field. */
    fieldId: (path: Path<Input>) => string;
    isDirty: (path?: Path<Input>) => boolean;
    /** @internal Shared with `useField`, `useWatch` and `useFieldArray`. */
    readonly store: FormStore<Input>;
    /** @internal */
    readonly idBase: string;
}

interface FieldArray<Item> {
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

type PathValue<T, P extends string> = string extends P ? unknown : P extends `${infer Head}.${infer Rest}` ? PathValue<Step<NonNullable<T>, Head>, Rest> : Step<NonNullable<T>, P>

type Path<T, Depth extends number = 8> = [Depth] extends [never] ? string : 0 extends 1 & T ? string : T extends Leaf ? never : T extends readonly (infer Item)[] ? `${number}` | (Item extends Leaf ? never : `${number}.${Path<Item, Down[Depth]>}`) : {
    [Key in keyof T & string]: NonNullable<T[Key]> extends Leaf ? Key : Key | `${Key}.${Path<NonNullable<T[Key]>, Down[Depth]>}`;
}[keyof T & string]

interface FieldOptions {
    /** `'checkbox'` gives `checked` (a boolean); `'radio'` gives `checked` for the `value` below. */
    type?: 'checkbox' | 'radio';
    /** For a radio: the value this radio stands for. */
    value?: string;
    /** Keep a number instead of text. An empty field becomes `undefined`. Money should stay text. */
    valueAsNumber?: boolean;
}

interface FieldProps {
    id: string;
    name: string;
    value?: string | readonly string[];
    checked?: boolean;
    /** Takes an event from an input, or a value. */
    onChange: (eventOrValue: unknown) => void;
    onBlur: () => void;
    ref: (element: HTMLElement | null) => void;
    'aria-invalid'?: true;
    'aria-describedby'?: string;
}

interface ErrorProps {
    id: string;
    'aria-live': 'polite';
}

interface FieldArrayItem {
    /** Stays with the item when the list is reordered. Use it as the React `key`. */
    key: string;
    index: number;
}
```
