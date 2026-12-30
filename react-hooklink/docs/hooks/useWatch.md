<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useWatch

Reads values from a form and renders again when they change. Give it a path to watch one field, and it renders again for that field alone.

```tsx
import { useForm, useWatch } from '@koiwu/react-hooklink';

export function Greeting() {
  const form = useForm({ initialValues: { name: '' } });
  const name = useWatch(form, 'name');

  return (
    <>
      <input aria-label="Name" {...form.field('name')} />
      <p>{name ? `Hello, ${name}` : 'Type your name'}</p>
    </>
  );
}
```

Read [Forms hooks](../forms.md#forms) first: it holds what every hook in this group shares.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useWatch<Input extends object>(form: Form<Input>): Input
function useWatch<Input extends object, P extends Path<Input>>(form: Form<Input>, path: P): PathValue<Input, P>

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

type Path<T, Depth extends number = 8> = [Depth] extends [never] ? string : 0 extends 1 & T ? string : T extends Leaf ? never : T extends readonly (infer Item)[] ? `${number}` | (Item extends Leaf ? never : `${number}.${Path<Item, Down[Depth]>}`) : {
    [Key in keyof T & string]: NonNullable<T[Key]> extends Leaf ? Key : Key | `${Key}.${Path<NonNullable<T[Key]>, Down[Depth]>}`;
}[keyof T & string]

type PathValue<T, P extends string> = string extends P ? unknown : P extends `${infer Head}.${infer Rest}` ? PathValue<Step<NonNullable<T>, Head>, Rest> : Step<NonNullable<T>, P>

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
```
