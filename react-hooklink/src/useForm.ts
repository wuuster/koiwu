import {
  useEffect,
  useId,
  useInsertionEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react';
import { createFormStore, type FieldRules, type FormMessages, type FormStore, type StandardSchema, type SubmitResult, type ValidateOn } from './formStore';
import { type Path, type PathValue } from './formPath';
import { useInspectable } from './inspect';
import { useIsomorphicLayoutEffect } from './useIsomorphicLayoutEffect';

export type { FieldRules, FormMessages, StandardSchema, SubmitResult, ValidateOn } from './formStore';
export type { Path, PathValue } from './formPath';
export { FormPathError } from './formPath';

export interface FormOptions<Input extends object, Output = Input> {
  initialValues: Input;
  /** Any Standard Schema: Zod, Valibot, ArkType and others. Fields hold its input type; `onSubmit` gets its output type. */
  schema?: StandardSchema<Input, Output>;
  /**
   * Checks for single fields, by path. Use `*` for each item of a list, as in `'payments.*.amount'`.
   * A field's own checks run before the schema, and a sync message skips the async check.
   */
  fields?: Readonly<Record<string, FieldRules<Input>>>;
  /** When a field is checked: `'blur'` (default; then on every change once it shows an error), `'change'` or `'submit'`. */
  validateOn?: ValidateOn;
  onSubmit?: (values: Output, context: { signal: AbortSignal }) => void | SubmitResult | Promise<void | SubmitResult>;
  /** Take new `initialValues` in when they change, keeping fields that were edited. Default: ignore them. */
  reinitialize?: boolean;
  messages?: FormMessages;
  /** A name for this form in developer tools. Only counts are reported, never values or messages. */
  label?: string;
}

export interface FieldOptions {
  /** `'checkbox'` gives `checked` (a boolean); `'radio'` gives `checked` for the `value` below. */
  type?: 'checkbox' | 'radio';
  /** For a radio: the value this radio stands for. */
  value?: string;
  /** Keep a number instead of text. An empty field becomes `undefined`. Money should stay text. */
  valueAsNumber?: boolean;
}

export interface FieldProps {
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

export interface ErrorProps {
  id: string;
  'aria-live': 'polite';
}

export interface Form<Input extends object> {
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
  readonly formProps: { onSubmit: (event?: FormEvent) => void; noValidate: true };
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

export const fieldId = (idBase: string, path: string) => `${idBase}-${path}`;
export const errorId = (idBase: string, path: string) => `${idBase}-${path}-error`;

function isEventLike(value: unknown): value is { target: HTMLInputElement } {
  return typeof value === 'object' && value !== null && 'target' in value && typeof (value as { target: unknown }).target === 'object' && (value as { target: unknown }).target !== null;
}

/** What an input's `onChange` should store, from an event or a plain value. */
export function readChange(arg: unknown, options?: FieldOptions): unknown {
  if (!isEventLike(arg)) return arg;
  const target = arg.target;
  if (options?.type === 'checkbox' || target.type === 'checkbox') return target.checked;
  if (target.type === 'file') return Array.from(target.files ?? []);
  if (target instanceof HTMLSelectElement && target.multiple) return Array.from(target.selectedOptions, (option) => option.value);
  if (options?.valueAsNumber) return target.value === '' ? undefined : Number(target.value);
  return target.value;
}

function toInput(raw: unknown): string | readonly string[] {
  if (raw === undefined || raw === null) return '';
  if (Array.isArray(raw) && raw.every((item) => typeof item === 'string')) return raw as string[];
  return typeof raw === 'object' ? '' : String(raw as string | number | boolean | bigint);
}

/** The props for one input. Shared by `form.field` and `useField`. */
export function fieldProps<Input extends object>(form: { store: FormStore<Input>; idBase: string }, path: string, options?: FieldOptions): FieldProps {
  const { store, idBase } = form;
  const raw = store.getValue(path);
  const hasError = store.getError(path) !== undefined;
  const props: FieldProps = {
    id: fieldId(idBase, path),
    name: path,
    onChange: (eventOrValue) => store.setValue(path, readChange(eventOrValue, options)),
    onBlur: () => store.blur(path),
    ref: store.register(path),
  };
  if (options?.type === 'checkbox') props.checked = raw === true;
  else if (options?.type === 'radio') {
    props.checked = raw === options.value;
    props.value = options.value ?? '';
  } else props.value = toInput(raw);
  if (hasError) {
    props['aria-invalid'] = true;
    props['aria-describedby'] = errorId(idBase, path);
  }
  return props;
}

// What the component that called `useForm` has read through `form.field`, so that it renders
// again for those fields and no others. Reads are noted during render and take effect once the
// render is committed, so a render that is thrown away changes nothing.
function createReadTracker() {
  let committed = new Map<string, number>();
  let reading = new Map<string, number>();
  return {
    begin() {
      reading = new Map();
    },
    note(path: string, version: number) {
      reading.set(path, version);
    },
    commit() {
      committed = reading;
    },
    sum(version: (path: string) => number) {
      let total = 0;
      for (const path of committed.keys()) total += version(path);
      return total;
    },
    changed(version: (path: string) => number) {
      for (const [path, seen] of committed) if (version(path) !== seen) return true;
      return false;
    },
  };
}

/**
 * Form state outside React: only the components that read a field render when it changes.
 * Fields are checked when they lose focus, then on every change while they show a message.
 *
 * @example
 * ```tsx
 * import { useForm } from '@koiwu/react-hooklink';
 *
 * type Signup = { email: string; password: string; agree: boolean };
 *
 * export function SignupForm() {
 *   const form = useForm<Signup>({
 *     initialValues: { email: '', password: '', agree: false },
 *     fields: {
 *       email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') },
 *     },
 *     onSubmit: async (values, { signal }) => {
 *       const response = await fetch('/api/signup', { method: 'POST', body: JSON.stringify(values), signal });
 *       if (!response.ok) return { formError: 'We could not sign you up. Try again.' };
 *     },
 *   });
 *
 *   return (
 *     <form {...form.formProps}>
 *       <label>
 *         Email
 *         <input type="email" {...form.field('email')} />
 *       </label>
 *       <p {...form.errorProps('email')}>{form.errors.email}</p>
 *
 *       <label>
 *         Password
 *         <input type="password" {...form.field('password')} />
 *       </label>
 *
 *       <label>
 *         <input type="checkbox" {...form.field('agree', { type: 'checkbox' })} />I agree
 *       </label>
 *
 *       {form.formError && <p role="alert">{form.formError}</p>}
 *       <button disabled={form.submitting}>Sign up</button>
 *     </form>
 *   );
 * }
 * ```
 *
 * @see node_modules/@koiwu/react-hooklink/docs/hooks/useForm.md
 */
export function useForm<Input extends object, Output = Input>(options: FormOptions<Input, Output>): Form<Input> {
  const [store] = useState(() => createFormStore<Input>(options.initialValues));
  const [tracker] = useState(createReadTracker);
  const idBase = useId();
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  useInsertionEffect(() => {
    store.configure({
      schema: options.schema as StandardSchema<never, unknown> | undefined,
      fields: options.fields as Readonly<Record<string, FieldRules<never>>> | undefined,
      validateOn: options.validateOn ?? 'blur',
      messages: options.messages,
      onSubmit: options.onSubmit as ((values: never, context: { signal: AbortSignal }) => unknown) | undefined,
    });
  });

  const version = (path: string) => store.fieldVersion(path);
  const snapshot = () => store.metaVersion() + store.errorsVersion() + tracker.sum(version);
  useSyncExternalStore(store.subscribe, snapshot, snapshot);
  tracker.begin();
  useIsomorphicLayoutEffect(() => {
    tracker.commit();
    if (tracker.changed(version)) rerender();
  });

  // New initial values are taken in only when asked, and never over what was edited.
  const lastInitial = useRef(options.initialValues);
  useEffect(() => {
    if (options.reinitialize && !Object.is(lastInitial.current, options.initialValues)) store.reinitialize(options.initialValues);
    lastInitial.current = options.initialValues;
  }, [store, options.initialValues, options.reinitialize]);

  useEffect(() => () => store.abortSubmit(), [store]);

  const [api] = useState(() => {
    const submit = () => store.submit();
    return {
      formProps: {
        onSubmit: (event?: FormEvent) => {
          event?.preventDefault();
          void submit();
        },
        noValidate: true as const,
      },
      errorProps: (path: string): ErrorProps => ({ id: errorId(idBase, path), 'aria-live': 'polite' }),
      getValues: () => store.getValues(),
      getValue: (path: string) => store.getValue(path),
      setValue: (path: string, value: unknown) => store.setValue(path, value),
      setError: (path: string, message: string | undefined) => store.setError(path, message),
      validate: async (paths?: readonly string[]) => {
        const { ok } = await store.validate(paths);
        if (!ok) store.focusFirstInvalid();
        return ok;
      },
      submit,
      reset: (values?: Input) => {
        store.reset(values);
      },
      resetField: (path: string) => store.resetField(path),
      focus: (path: string) => store.focusField(path),
      fieldId: (path: string) => fieldId(idBase, path),
      isDirty: (path?: string) => store.isDirty(path),
    };
  });
  const meta = store.getMeta();
  const errors = store.getErrors();
  useInspectable(
    'useForm',
    { submitting: meta.submitting, submitCount: meta.submitCount, errorCount: Object.keys(errors).length },
    options.label,
  );

  return {
    ...api,
    store,
    idBase,
    errors,
    submitting: meta.submitting,
    submitCount: meta.submitCount,
    formError: meta.formError,
    submitError: meta.submitError,
    droppedErrors: meta.droppedErrors,
    field: (path: string, fieldOptions?: FieldOptions) => {
      tracker.note(path, store.fieldVersion(path));
      return fieldProps({ store, idBase }, path, fieldOptions);
    },
  } as unknown as Form<Input>;
}
