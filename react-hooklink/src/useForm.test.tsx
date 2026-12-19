import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { StrictMode, useRef, useSyncExternalStore } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FormPathError } from './formPath';
import type { StandardIssue, StandardSchema } from './formStore';
import { useField } from './useField';
import { useFormState } from './useFormState';
import { useFieldArray } from './useFieldArray';
import { useForm, type Form, type FormOptions } from './useForm';
import { useWatch } from './useWatch';

// A tiny schema that follows the Standard Schema contract, so no schema library is needed here.
function schema<T extends object>(check: (value: T) => StandardIssue[]): StandardSchema<T, T> {
  return {
    '~standard': {
      version: 1,
      vendor: 'test',
      validate: (value) => {
        const issues = check(value as T);
        return issues.length > 0 ? { issues } : { value: value as T };
      },
    },
  };
}

const settle = () => act(async () => {});
const make = <T extends object, O = T>(options: FormOptions<T, O>) => renderHook(() => useForm<T, O>(options));

type Profile = { name: string; email: string; age?: number; agree: boolean };
const profile: Profile = { name: '', email: '', agree: false };

describe('useForm: values and field props', () => {
  it('gives each input its value, name, id and handlers', () => {
    const { result } = make({ initialValues: { ...profile, name: 'Ada' } });
    const props = result.current.field('name');
    expect(props).toMatchObject({ name: 'name', value: 'Ada' });
    expect(props.id).toContain('name');
    expect(props['aria-invalid']).toBeUndefined();
    expect(typeof props.onChange).toBe('function');
  });

  it('takes a change from an event, a value, a checkbox and a number', () => {
    const { result } = make({ initialValues: profile });
    act(() => result.current.field('name').onChange({ target: { value: 'Grace', type: 'text' } }));
    expect(result.current.getValue('name')).toBe('Grace');
    act(() => result.current.field('email').onChange('a@b.c'));
    expect(result.current.getValue('email')).toBe('a@b.c');
    act(() => result.current.field('agree', { type: 'checkbox' }).onChange({ target: { checked: true, type: 'checkbox' } }));
    expect(result.current.getValue('agree')).toBe(true);
    expect(result.current.field('agree', { type: 'checkbox' }).checked).toBe(true);
    act(() => result.current.field('age', { valueAsNumber: true }).onChange({ target: { value: '42', type: 'number' } }));
    expect(result.current.getValue('age')).toBe(42);
    act(() => result.current.field('age', { valueAsNumber: true }).onChange({ target: { value: '', type: 'number' } }));
    expect(result.current.getValue('age')).toBeUndefined();
    expect(result.current.field('age').value).toBe('');
  });

  it('marks radios as checked by value', () => {
    const { result } = make({ initialValues: { size: 'm' } });
    expect(result.current.field('size', { type: 'radio', value: 'm' })).toMatchObject({ checked: true, value: 'm' });
    expect(result.current.field('size', { type: 'radio', value: 'l' }).checked).toBe(false);
  });

  it('reads selects and file inputs', () => {
    const { result } = make({ initialValues: { tags: [] as string[], files: [] as File[] } });
    const select = document.createElement('select');
    select.multiple = true;
    for (const v of ['a', 'b', 'c']) select.add(new Option(v, v, false, v !== 'b'));
    act(() => result.current.field('tags').onChange({ target: select }));
    expect(result.current.getValue('tags')).toEqual(['a', 'c']);
    expect(result.current.field('tags').value).toEqual(['a', 'c']);
    const input = document.createElement('input');
    input.type = 'file';
    act(() => result.current.field('files').onChange({ target: input }));
    expect(result.current.getValue('files')).toEqual([]);
  });

  it('refuses unsafe paths instead of writing to them', () => {
    const { result } = make({ initialValues: profile });
    expect(() => result.current.field('__proto__.x' as never)).toThrow(FormPathError);
    expect(() => result.current.setValue('constructor.prototype.x' as never, 1 as never)).toThrow(FormPathError);
    expect(() => result.current.getValue('' as never)).toThrow(FormPathError);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });

  it('renders the component that read the field when it changes', () => {
    function Probe() {
      const form = useForm({ initialValues: profile });
      return <input aria-label="name" {...form.field('name')} />;
    }
    render(<Probe />);
    fireEvent.change(screen.getByLabelText('name'), { target: { value: 'Lin' } });
    expect((screen.getByLabelText('name') as HTMLInputElement).value).toBe('Lin');
  });
});

describe('useForm: checking fields', () => {
  const rules = { fields: { name: { validate: (v: unknown) => (v ? undefined : 'Name is required') } } };

  it('checks a field on blur, then on every change while it shows a message', async () => {
    const { result } = make({ initialValues: profile, ...rules });
    act(() => result.current.field('name').onChange('x'));
    await settle();
    expect(result.current.errors).toEqual({}); // nothing yet: it has not been left
    act(() => result.current.field('name').onChange(''));
    act(() => result.current.field('name').onBlur());
    await settle();
    expect(result.current.errors.name).toBe('Name is required');
    expect(result.current.field('name')['aria-invalid']).toBe(true);
    expect(result.current.field('name')['aria-describedby']).toBe(result.current.errorProps('name').id);
    act(() => result.current.field('name').onChange('Ada'));
    await settle();
    expect(result.current.errors).toEqual({});
    expect(result.current.field('name')['aria-invalid']).toBeUndefined();
  });

  it("'change' checks as the person types and 'submit' only on submit", async () => {
    const change = make({ initialValues: profile, validateOn: 'change', ...rules });
    act(() => change.result.current.field('name').onChange('a'));
    act(() => change.result.current.field('name').onChange(''));
    await settle();
    expect(change.result.current.errors.name).toBe('Name is required');

    const onSubmit = make({ initialValues: profile, validateOn: 'submit', ...rules });
    act(() => onSubmit.result.current.field('name').onBlur());
    await settle();
    expect(onSubmit.result.current.errors).toEqual({});
    await act(async () => void (await onSubmit.result.current.validate()));
    expect(onSubmit.result.current.errors.name).toBe('Name is required');
    act(() => onSubmit.result.current.field('name').onChange('Ada')); // clears at once, no check
    expect(onSubmit.result.current.errors).toEqual({});
  });

  it('uses schema issues for the field they point at', async () => {
    const s = schema<Profile>((v) => [
      ...(v.email.includes('@') ? [] : [{ message: 'Not an email', path: ['email'] }]),
      ...(v.name ? [] : [{ message: 'Name needed', path: [{ key: 'name' }] }]),
    ]);
    const { result } = make({ initialValues: profile, schema: s });
    act(() => result.current.field('email').onBlur());
    await settle();
    expect(result.current.errors).toEqual({ email: 'Not an email' });
  });

  it("puts a field's own check before the schema, and a sync message before the async check", async () => {
    const order: string[] = [];
    const s = schema<Profile>(() => {
      order.push('schema');
      return [{ message: 'from schema', path: ['name'] }];
    });
    const { result } = make({
      initialValues: profile,
      schema: s,
      fields: {
        name: {
          validate: () => (order.push('sync'), 'from rule'),
          validateAsync: async () => (order.push('async'), 'from async'),
        },
      },
    });
    act(() => result.current.field('name').onBlur());
    await settle();
    expect(order).toEqual(['sync']);
    expect(result.current.errors.name).toBe('from rule');
  });

  it('runs the async check last, and only the newest answer is shown', async () => {
    const answers: Array<(m: string | undefined) => void> = [];
    const signals: AbortSignal[] = [];
    const { result } = make({
      initialValues: profile,
      fields: {
        name: {
          validateAsync: (_v, _all, signal) => {
            signals.push(signal);
            return new Promise((resolve) => answers.push(resolve));
          },
        },
      },
    });
    act(() => result.current.field('name').onBlur());
    act(() => result.current.setValue('name', 'x'));
    act(() => result.current.field('name').onBlur());
    expect(signals).toHaveLength(2);
    expect(signals[0]?.aborted).toBe(true);
    await act(async () => answers[1]?.('taken'));
    await act(async () => answers[0]?.('stale'));
    expect(result.current.errors.name).toBe('taken');
  });

  it('treats a check that throws or rejects as a failure, never as valid', async () => {
    const thrown = make({ initialValues: profile, fields: { name: { validate: () => { throw new Error('boom'); } } }, messages: { validationFailed: 'Could not check' } });
    act(() => thrown.result.current.field('name').onBlur());
    await settle();
    expect(thrown.result.current.errors.name).toBe('Could not check');

    const rejected = make({ initialValues: profile, fields: { name: { validateAsync: () => Promise.reject(new Error('down')) } } });
    act(() => rejected.result.current.field('name').onBlur());
    await settle();
    expect(rejected.result.current.errors.name).toMatch(/could not be checked/i);

    const broken = make({ initialValues: profile, schema: { '~standard': { version: 1, vendor: 't', validate: () => { throw new Error('schema'); } } } });
    act(() => broken.result.current.field('name').onBlur());
    await settle();
    expect(broken.result.current.errors.name).toMatch(/could not be checked/i);
  });

  it('does not let an answer for a removed item or a reset form land', async () => {
    let answer!: (m: string | undefined) => void;
    const { result } = make({
      initialValues: { rows: [{ v: '' }] },
      fields: { 'rows.*.v': { validateAsync: () => new Promise((resolve) => (answer = resolve)) } },
    });
    act(() => result.current.field('rows.0.v').onBlur());
    act(() => result.current.store.remove('rows', 0));
    await act(async () => answer('late'));
    expect(result.current.errors).toEqual({});
  });
});

describe('useForm: submit', () => {
  const rules = { fields: { name: { validate: (v: unknown) => (v ? undefined : 'Name is required') } } };

  it('does not call onSubmit while a field is invalid, and focuses the first invalid field in page order', async () => {
    const onSubmit = vi.fn();
    function Probe() {
      const form = useForm({ initialValues: profile, fields: { name: rules.fields.name, email: { validate: (v) => (v ? undefined : 'Email is required') } }, onSubmit });
      return (
        <form {...form.formProps}>
          <input aria-label="email" {...form.field('email')} />
          <input aria-label="name" {...form.field('name')} />
          <button>Send</button>
        </form>
      );
    }
    render(<Probe />);
    await act(async () => void fireEvent.click(screen.getByText('Send')));
    await settle();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByLabelText('email')); // first on the page, not first declared
  });

  it('gives onSubmit the schema output and an abort signal, and clears errors', async () => {
    const onSubmit = vi.fn();
    const s: StandardSchema<{ n: string }, { n: number }> = {
      '~standard': { version: 1, vendor: 't', validate: (v) => ({ value: { n: Number((v as { n: string }).n) } }) },
    };
    const { result } = make({ initialValues: { n: '5' }, schema: s, onSubmit });
    await act(async () => void (await result.current.submit()));
    expect(onSubmit).toHaveBeenCalledWith({ n: 5 }, expect.objectContaining({ signal: expect.any(AbortSignal) }));
    expect(result.current.submitCount).toBe(1);
    expect(result.current.submitting).toBe(false);
  });

  it('runs one submit at a time', async () => {
    let finish!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { result } = make({ initialValues: profile, onSubmit });
    let first!: Promise<boolean>;
    let second!: Promise<boolean>;
    await act(async () => {
      first = result.current.submit();
      second = result.current.submit();
    });
    expect(result.current.submitting).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    expect(await first).toBe(true);
    expect(await second).toBe(true);
    expect(result.current.submitting).toBe(false);
  });

  it('keeps what onSubmit threw, shows a form message, and lets the person try again', async () => {
    const failure = new Error('network');
    const onSubmit = vi.fn().mockRejectedValueOnce(failure).mockResolvedValue(undefined);
    const { result } = make({ initialValues: profile, onSubmit });
    await act(async () => void (await result.current.submit()));
    expect(result.current.submitError).toBe(failure);
    expect(result.current.formError).toBeTruthy();
    await act(async () => void (await result.current.submit()));
    expect(result.current.submitError).toBeUndefined();
    expect(result.current.formError).toBeUndefined();
  });

  it('attaches server errors to fields and reports the form message', async () => {
    const { result } = make({
      initialValues: profile,
      onSubmit: () => ({ errors: { email: 'Already registered' }, formError: 'Please fix the form' }),
    });
    let ok: boolean | undefined;
    await act(async () => void (ok = await result.current.submit()));
    expect(ok).toBe(false);
    expect(result.current.errors).toEqual({ email: 'Already registered' });
    expect(result.current.formError).toBe('Please fix the form');
  });

  it('drops a server error when the field changed after the submit (HL-68)', async () => {
    let finish!: (r: { errors: Record<string, string> }) => void;
    const { result } = make({
      initialValues: { ...profile, email: 'a@b.c', name: 'Ada' },
      onSubmit: () => new Promise((resolve) => (finish = resolve)),
    });
    let done!: Promise<boolean>;
    await act(async () => {
      done = result.current.submit();
    });
    act(() => result.current.setValue('email', 'new@b.c')); // typed while the request was out
    await act(async () => finish({ errors: { email: 'Taken', name: 'Too short' } }));
    await done;
    expect(result.current.errors).toEqual({ name: 'Too short' }); // the unchanged field keeps its message
    expect(result.current.droppedErrors).toBe(1);
    expect(result.current.formError).toMatch(/1 message/);
  });

  it('keeps a server error with its item when the list was reordered, and drops it when the item is gone', async () => {
    let finish!: (r: { errors: Record<string, string> }) => void;
    const { result } = make({
      initialValues: { rows: [{ v: 'a' }, { v: 'b' }, { v: 'c' }] },
      onSubmit: () => new Promise((resolve) => (finish = resolve)),
    });
    let done!: Promise<boolean>;
    await act(async () => {
      done = result.current.submit();
    });
    act(() => result.current.store.swap('rows', 0, 2)); // c, b, a
    await act(async () => finish({ errors: { 'rows.0.v': 'bad a', 'rows.1.v': 'bad b' } }));
    await done;
    // "bad a" was about item "a", which is now at position 2; "bad b" is still at 1.
    expect(result.current.errors).toEqual({ 'rows.2.v': 'bad a', 'rows.1.v': 'bad b' });
  });

  it('drops a server error for an unsafe path or with no message, and keeps one for a field that has no value yet', async () => {
    const { result } = make({
      initialValues: profile,
      // `age` is optional and has no value yet; the server may still have something to say about it.
      onSubmit: () => ({ errors: { '__proto__.x': 'bad', age: 'Too young', name: '' } }),
    });
    let ok: boolean | undefined;
    await act(async () => void (ok = await result.current.submit()));
    expect(ok).toBe(false); // a message from the server means the submit did not go through
    expect(result.current.droppedErrors).toBe(2);
    expect(result.current.errors).toEqual({ age: 'Too young' });
  });

  it('does not report a result when the form was reset during the submit', async () => {
    let finish!: () => void;
    const { result } = make({ initialValues: profile, onSubmit: () => new Promise<void>((resolve) => (finish = resolve)) });
    await act(async () => void result.current.submit());
    act(() => result.current.reset());
    await act(async () => finish());
    expect(result.current.submitting).toBe(false);
    expect(result.current.submitCount).toBe(0);
  });

  it('aborts the signal of a submit in flight when the form unmounts', async () => {
    let signal!: AbortSignal;
    const { result, unmount } = make({
      initialValues: profile,
      onSubmit: (_v, context) => {
        signal = context.signal;
        return new Promise<void>(() => {});
      },
    });
    await act(async () => void result.current.submit());
    unmount();
    expect(signal.aborted).toBe(true);
  });

  it('submits through the form element and prevents the page reload', async () => {
    const onSubmit = vi.fn();
    function Probe() {
      const form = useForm({ initialValues: profile, onSubmit });
      return (
        <form {...form.formProps} aria-label="f">
          <button>Go</button>
        </form>
      );
    }
    render(<Probe />);
    const event = new Event('submit', { bubbles: true, cancelable: true });
    await act(async () => void screen.getByLabelText('f').dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe('useForm: lists', () => {
  type Rows = { rows: { v: string }[] };
  const initial: Rows = { rows: [{ v: 'a' }, { v: 'b' }, { v: 'c' }] };
  const rule = { 'rows.*.v': { validate: (v: unknown) => (v === 'b' ? 'b is not allowed' : undefined) } };

  function setup() {
    return renderHook(() => {
      const form = useForm<Rows>({ initialValues: initial, fields: rule });
      const rows = useFieldArray(form, 'rows');
      return { form, rows };
    });
  }

  it('lists items with keys that stay with the item', () => {
    const { result } = setup();
    const keys = result.current.rows.items.map((i) => i.key);
    expect(new Set(keys).size).toBe(3);
    act(() => result.current.rows.move(0, 2));
    expect(result.current.rows.items.map((i) => i.key)).toEqual([keys[1], keys[2], keys[0]]);
    expect(result.current.form.getValues().rows.map((r) => r.v)).toEqual(['b', 'c', 'a']);
  });

  it('keeps an error with its item when items are moved, swapped or an earlier one is removed', async () => {
    const { result } = setup();
    await act(async () => void (await result.current.form.validate()));
    expect(result.current.form.errors).toEqual({ 'rows.1.v': 'b is not allowed' });
    act(() => result.current.rows.swap(1, 2)); // a, c, b
    expect(result.current.form.errors).toEqual({ 'rows.2.v': 'b is not allowed' });
    act(() => result.current.rows.remove(0)); // c, b
    expect(result.current.form.errors).toEqual({ 'rows.1.v': 'b is not allowed' });
    act(() => result.current.rows.prepend({ v: 'z' }));
    expect(result.current.form.errors).toEqual({ 'rows.2.v': 'b is not allowed' });
    act(() => result.current.rows.insert(1, { v: 'y' }));
    expect(result.current.form.errors).toEqual({ 'rows.3.v': 'b is not allowed' });
  });

  it('forgets the error of a removed item, and of a replaced list', async () => {
    const { result } = setup();
    await act(async () => void (await result.current.form.validate()));
    act(() => result.current.rows.remove(1));
    expect(result.current.form.errors).toEqual({});
    await act(async () => void (await result.current.form.validate()));
    act(() => result.current.rows.append({ v: 'b' }));
    await act(async () => void (await result.current.form.validate()));
    expect(Object.keys(result.current.form.errors)).toEqual(['rows.2.v']);
    act(() => result.current.rows.replace([{ v: 'q' }]));
    expect(result.current.form.errors).toEqual({});
    expect(result.current.rows.length).toBe(1);
  });

  it('ignores moves and removals outside the list', () => {
    const { result } = setup();
    const before = result.current.form.getValues();
    act(() => result.current.rows.remove(9));
    act(() => result.current.rows.move(0, 9));
    act(() => result.current.rows.swap(-1, 1));
    expect(result.current.form.getValues()).toEqual(before);
  });

  it('refuses to edit something that is not a list', () => {
    const { result } = renderHook(() => useForm({ initialValues: { a: { b: 1 } } }));
    expect(() => result.current.store.append('a', 1)).toThrow(FormPathError);
  });

  it('starts a list that does not exist yet', () => {
    const { result } = renderHook(() => {
      const form = useForm<{ tags?: string[] }>({ initialValues: {} });
      return { form, tags: useFieldArray(form, 'tags') };
    });
    act(() => result.current.tags.append('x'));
    expect(result.current.form.getValues()).toEqual({ tags: ['x'] });
  });
});

describe('useForm: reset and new initial values', () => {
  it('reset() puts initial values back and clears messages and submit state', async () => {
    const { result } = make({ initialValues: profile, fields: { name: { validate: () => 'bad' } } });
    act(() => result.current.setValue('name', 'x'));
    act(() => result.current.field('name').onBlur());
    await settle();
    expect(result.current.errors.name).toBe('bad');
    act(() => result.current.reset());
    expect(result.current.getValues()).toEqual(profile);
    expect(result.current.errors).toEqual({});
    expect(result.current.isDirty()).toBe(false);
  });

  it('reset(values) takes new initial values', () => {
    const { result } = make({ initialValues: profile });
    act(() => result.current.reset({ ...profile, name: 'New' }));
    expect(result.current.getValue('name')).toBe('New');
    act(() => result.current.setValue('name', 'Edited'));
    act(() => result.current.reset());
    expect(result.current.getValue('name')).toBe('New');
  });

  it('resetField() restores one field and its message only', async () => {
    const { result } = make({ initialValues: { ...profile, name: 'Ada' }, fields: { email: { validate: () => 'bad' } } });
    act(() => result.current.setValue('name', 'x'));
    act(() => result.current.setValue('email', 'y'));
    act(() => result.current.field('email').onBlur());
    await settle();
    act(() => result.current.resetField('name'));
    expect(result.current.getValue('name')).toBe('Ada');
    expect(result.current.getValue('email')).toBe('y');
    expect(result.current.errors.email).toBe('bad');
  });

  it('ignores new initialValues unless asked, and keeps edited fields when asked', () => {
    const ignoring = renderHook(({ v }) => useForm({ initialValues: v }), { initialProps: { v: { name: 'A', email: 'a' } } });
    ignoring.rerender({ v: { name: 'B', email: 'b' } });
    expect(ignoring.result.current.getValue('name')).toBe('A');

    const taking = renderHook(({ v }) => useForm({ initialValues: v, reinitialize: true }), { initialProps: { v: { name: 'A', email: 'a' } } });
    act(() => taking.result.current.setValue('email', 'typed'));
    taking.rerender({ v: { name: 'B', email: 'b' } });
    expect(taking.result.current.getValue('name')).toBe('B'); // not edited: follows the new value
    expect(taking.result.current.getValue('email')).toBe('typed'); // edited: kept
  });

  it('tracks which fields differ from their initial value', () => {
    const { result } = make({ initialValues: profile });
    expect(result.current.isDirty()).toBe(false);
    act(() => result.current.setValue('name', 'x'));
    expect(result.current.isDirty()).toBe(true);
    expect(result.current.isDirty('name')).toBe(true);
    expect(result.current.isDirty('email')).toBe(false);
  });
});

describe('useField and useWatch', () => {
  it('useField exposes value, message, touched and dirty, and subscribes by itself', async () => {
    const { result } = renderHook(() => {
      const form = useForm({ initialValues: profile, fields: { name: { validate: (v: unknown) => (v ? undefined : 'Required') } } });
      return { form, name: useField(form, 'name') };
    });
    expect(result.current.name).toMatchObject({ value: '', error: undefined, touched: false, dirty: false });
    act(() => result.current.name.blur());
    await settle();
    expect(result.current.name).toMatchObject({ error: 'Required', touched: true });
    expect(result.current.name.props['aria-describedby']).toBe(result.current.name.errorProps.id);
    act(() => result.current.name.setValue('Ada'));
    await settle();
    expect(result.current.name).toMatchObject({ value: 'Ada', error: undefined, dirty: true });
  });

  it('useWatch follows one path or all values', () => {
    const { result } = renderHook(() => {
      const form = useForm({ initialValues: { a: 1, b: { c: 2 } } });
      return { form, a: useWatch(form, 'a'), all: useWatch(form) };
    });
    act(() => result.current.form.setValue('a', 5));
    expect(result.current.a).toBe(5);
    expect(result.current.all).toEqual({ a: 5, b: { c: 2 } });
  });
});

describe('useForm: renders only what reads what changed', () => {
  it('typing in one of 1,000 fields renders that field and nothing else (HL-70)', () => {
    const renders = new Map<string, number>();
    let formRenders = 0;
    const initial = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`f${i}`, ''])) as Record<string, string>;

    function Item({ form, name }: { form: Form<Record<string, string>>; name: string }) {
      renders.set(name, (renders.get(name) ?? 0) + 1);
      const field = useField(form, name);
      return <input aria-label={name} {...field.props} />;
    }
    function Probe() {
      const form = useForm({ initialValues: initial });
      formRenders++;
      return (
        <form>
          {Object.keys(initial).map((name) => (
            <Item key={name} form={form} name={name} />
          ))}
        </form>
      );
    }
    // How often React renders a controlled input on one change with a plain external store: the baseline.
    let baseline = 0;
    let plain = '';
    const listeners = new Set<() => void>();
    function Plain() {
      const v = useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), () => plain, () => plain);
      baseline++;
      return (
        <input
          aria-label="plain"
          value={v}
          onChange={(e) => {
            plain = e.target.value;
            listeners.forEach((l) => l());
          }}
        />
      );
    }
    const reference = render(<Plain />);
    baseline = 0;
    fireEvent.change(screen.getByLabelText('plain'), { target: { value: 'x' } });
    reference.unmount();

    render(<Probe />);
    renders.clear();
    const formBefore = formRenders;
    fireEvent.change(screen.getByLabelText('f500'), { target: { value: 'x' } });
    expect(renders.get('f500')).toBe(baseline);
    expect(renders.size).toBe(1); // none of the other 999 rendered
    expect(formRenders).toBe(formBefore); // the form component read no field, so it did not render
  });

  it('a component that read a field through form.field renders again for it, and not for others', () => {
    let renders = 0;
    function Probe() {
      const form = useForm({ initialValues: { a: '', b: '' } });
      renders++;
      return (
        <>
          <input aria-label="a" {...form.field('a')} />
          <button onClick={() => form.setValue('b', 'x')}>set b</button>
        </>
      );
    }
    render(<Probe />);
    const base = renders;
    fireEvent.click(screen.getByText('set b'));
    expect(renders).toBe(base);
    fireEvent.change(screen.getByLabelText('a'), { target: { value: 'x' } });
    expect(renders).toBeGreaterThan(base);
  });
});

describe('useForm: drafts', () => {
  const draftKey = 'hl-test-draft';
  const options = (extra: Partial<FormOptions<{ name: string; password: string; note: string }>> = {}): FormOptions<{ name: string; password: string; note: string }> => ({
    initialValues: { name: '', password: '', note: '' },
    draft: { key: draftKey, include: ['name', 'password'], delay: 10 },
    ...extra,
  });

  it('is off unless asked: nothing is read or written', () => {
    sessionStorage.clear();
    const { result } = make({ initialValues: { name: '' } });
    act(() => result.current.setValue('name', 'x'));
    expect(sessionStorage.length).toBe(0);
  });

  it('saves only the listed fields and never a password, and restores them after mount', async () => {
    vi.useFakeTimers();
    sessionStorage.clear();
    const first = make(options());
    act(() => first.result.current.setValue('name', 'Ada'));
    act(() => first.result.current.setValue('password', 'hunter2'));
    act(() => first.result.current.setValue('note', 'secret note'));
    act(() => void vi.advanceTimersByTime(50));
    const saved = sessionStorage.getItem(draftKey) ?? '';
    expect(JSON.parse(saved)).toEqual({ name: 'Ada' });
    expect(saved).not.toContain('hunter2');
    expect(saved).not.toContain('secret note');
    first.unmount();

    const second = make(options());
    expect(second.result.current.getValue('name')).toBe('Ada');
    expect(second.result.current.getValue('password')).toBe('');
    vi.useRealTimers();
  });

  it('does not save a field rendered as a password input, whatever it is called', () => {
    vi.useFakeTimers();
    sessionStorage.clear();
    function Probe() {
      const form = useForm({ initialValues: { secret: '' }, draft: { key: draftKey, include: ['secret'], delay: 10 } });
      return <input aria-label="s" type="password" {...form.field('secret')} />;
    }
    render(<Probe />);
    fireEvent.change(screen.getByLabelText('s'), { target: { value: 'abc' } });
    act(() => void vi.advanceTimersByTime(50));
    expect(sessionStorage.getItem(draftKey)).toBeNull();
    vi.useRealTimers();
  });

  it('is cleared after a successful submit and by reset, and a draft never overrides on the first render', async () => {
    vi.useFakeTimers();
    sessionStorage.clear();
    sessionStorage.setItem(draftKey, JSON.stringify({ name: 'Old' }));
    const seen: string[] = [];
    const { result } = renderHook(() => {
      const form = useForm(options({ onSubmit: () => {} }));
      seen.push(form.getValue('name'));
      return form;
    });
    expect(seen[0]).toBe(''); // first render matches the server
    expect(result.current.getValue('name')).toBe('Old');
    await act(async () => void (await result.current.submit()));
    expect(sessionStorage.getItem(draftKey)).toBeNull();
    sessionStorage.setItem(draftKey, '{"name":"x"}');
    act(() => result.current.reset());
    expect(sessionStorage.getItem(draftKey)).toBeNull();
    vi.useRealTimers();
  });

  it('a draft keeps what was typed while the form was being sent (sibling of HL-111)', async () => {
    vi.useFakeTimers();
    sessionStorage.clear();
    let finish!: () => void;
    const { result } = renderHook(() => useForm(options({ onSubmit: () => new Promise<void>((resolve) => (finish = resolve)) })));
    let sent!: Promise<boolean>;
    act(() => void (sent = result.current.submit()));
    await act(async () => void (await vi.advanceTimersByTimeAsync(0))); // the check is done and onSubmit is called
    act(() => result.current.setValue('name', 'Typed meanwhile'));
    act(() => void vi.advanceTimersByTime(50));
    expect(JSON.parse(sessionStorage.getItem(draftKey) ?? 'null')).toEqual({ name: 'Typed meanwhile' });
    await act(async () => {
      finish();
      await sent;
    });
    expect(JSON.parse(sessionStorage.getItem(draftKey) ?? 'null')).toEqual({ name: 'Typed meanwhile' });
    vi.useRealTimers();
  });

  it('survives broken or blocked storage and malformed drafts', () => {
    sessionStorage.setItem(draftKey, 'not json');
    expect(() => make(options())).not.toThrow();
    sessionStorage.setItem(draftKey, '[1,2]');
    expect(() => make(options())).not.toThrow();
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });
    vi.useFakeTimers();
    const { result } = make(options());
    expect(() => {
      act(() => result.current.setValue('name', 'x'));
      act(() => void vi.advanceTimersByTime(50));
    }).not.toThrow();
    vi.useRealTimers();
    spy.mockRestore();
  });

  it("can use localStorage when asked", () => {
    localStorage.clear();
    vi.useFakeTimers();
    const { result } = make(options({ draft: { key: draftKey, include: ['name'], delay: 5, storage: 'local' } }));
    act(() => result.current.setValue('name', 'L'));
    act(() => void vi.advanceTimersByTime(20));
    expect(localStorage.getItem(draftKey)).toBe('{"name":"L"}');
    vi.useRealTimers();
    localStorage.clear();
  });
});

describe('useForm: React behavior', () => {
  it('works in StrictMode, with effects run twice', async () => {
    const { result } = renderHook(() => useForm({ initialValues: profile, fields: { name: { validate: () => 'bad' } } }), { wrapper: StrictMode });
    act(() => result.current.field('name').onBlur());
    await settle();
    expect(result.current.errors.name).toBe('bad');
  });

  it('reports only counts and booleans to the inspector, never values or messages', async () => {
    const { inspector } = await import('./inspect');
    inspector.enable();
    try {
      const { result } = make({
        initialValues: { name: 'secret-value' },
        fields: { name: { validate: () => 'secret-message' } },
        onSubmit: () => ({ formError: 'secret-form-message' }),
        label: 'signup',
      });
      act(() => result.current.field('name').onBlur());
      await settle();
      await act(async () => void (await result.current.submit()));
      const entries = inspector.entries().filter((entry) => entry.hook === 'useForm');
      expect(entries).toHaveLength(1);
      expect(entries[0]).toMatchObject({ label: 'signup', value: { submitting: false, submitCount: 1, errorCount: 1 } });
      const dump = JSON.stringify(entries);
      for (const secret of ['secret-value', 'secret-message', 'secret-form-message']) expect(dump).not.toContain(secret);
    } finally {
      act(() => inspector.disable());
    }
  });

  it('keeps functions stable across renders so they can be used in dependency lists', () => {
    const { result, rerender } = make({ initialValues: profile });
    const before = result.current;
    rerender();
    expect(result.current.setValue).toBe(before.setValue);
    expect(result.current.submit).toBe(before.submit);
    expect(result.current.formProps).toBe(before.formProps);
    expect(result.current.field('name').ref).toBe(before.field('name').ref);
  });

  it('registers elements for focus, and lets code focus a field by path', () => {
    function Probe({ capture }: { capture: (f: Form<Profile>) => void }) {
      const form = useForm({ initialValues: profile });
      const once = useRef(false);
      if (!once.current) {
        once.current = true;
        capture(form);
      }
      return <input aria-label="name" {...form.field('name')} />;
    }
    let form!: Form<Profile>;
    render(<Probe capture={(f) => (form = f)} />);
    expect(form.focus('name')).toBe(true);
    expect(document.activeElement).toBe(screen.getByLabelText('name'));
    expect(form.focus('email')).toBe(false);
  });
});

describe('useFormState and fieldId', () => {
  it('useFormState renders for messages and submit state, not for values', async () => {
    let renders = 0;
    const { result } = renderHook(() => {
      const form = useForm({ initialValues: { name: '' }, fields: { name: { validate: (v: unknown) => (v ? undefined : 'Required') } }, onSubmit: () => {} });
      return form;
    });
    const state = renderHook(
      () => {
        renders++;
        return useFormState(result.current);
      },
    );
    const base = renders;
    act(() => result.current.setValue('name', 'x'));
    expect(renders).toBe(base);
    act(() => result.current.setValue('name', ''));
    await act(async () => void (await result.current.submit()));
    expect(state.result.current.errors).toEqual({ name: 'Required' });
    expect(state.result.current).toMatchObject({ submitting: false, submitCount: 1, droppedErrors: 0, formError: undefined, submitError: undefined });
    expect(renders).toBeGreaterThan(base);
  });

  it('fieldId matches the id that field() gives', () => {
    const { result } = make({ initialValues: { a: { b: '' } } });
    expect(result.current.fieldId('a.b')).toBe(result.current.field('a.b').id);
  });
});

describe('useForm: drafts, round 4 (HL-114 to HL-116)', () => {
  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
  });
  const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  it('HL-114: a listed parent keeps no password or token inside it, however deep', async () => {
    vi.useFakeTimers();
    const { result } = make({
      initialValues: { profile: { name: '', password: '', token: '', list: [{ label: '', pin: '' }] } },
      draft: { key: 'p', include: ['profile'], delay: 10 },
    });
    act(() => result.current.setValue('profile', { name: 'Ada', password: 'fake-secret', token: 'fake-token', list: [{ label: 'a', pin: '1234' }] }));
    await tick(50);
    const stored = sessionStorage.getItem('p') ?? '';
    expect(stored).toContain('Ada');
    expect(stored).not.toMatch(/fake-secret|fake-token|1234/);
    expect(JSON.parse(stored)).toEqual({ profile: { name: 'Ada', list: [{ label: 'a' }] } });
  });

  it('HL-114: a stored parent cannot bring a password back, and what is typed in the form stays', () => {
    sessionStorage.setItem('r', JSON.stringify({ profile: { name: 'Ada', password: 'planted', nested: { token: 'planted' } } }));
    const { result } = make({
      initialValues: { profile: { name: '', password: 'typed', nested: { token: 'typed-token', other: 'x' } } },
      draft: { key: 'r', include: ['profile'] },
    });
    expect(result.current.getValues().profile).toEqual({ name: 'Ada', password: 'typed', nested: { token: 'typed-token', other: 'x' } });
  });

  it('HL-115: a draft still waiting to be written is not written after a successful submit', async () => {
    vi.useFakeTimers();
    const { result } = make({ initialValues: { name: '' }, draft: { key: 'd', include: ['name'], delay: 10 } });
    act(() => result.current.setValue('name', 'A'));
    await act(async () => {
      expect(await result.current.submit()).toBe(true);
    });
    await tick(100);
    expect(sessionStorage.getItem('d')).toBeNull();
  });

  it('HL-116: a second submit that joins one already going does not erase what was typed after the first', async () => {
    vi.useFakeTimers();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const sent: string[] = [];
    const { result } = make({
      initialValues: { name: '' },
      draft: { key: 'j', include: ['name'], delay: 10 },
      onSubmit: async (v) => {
        sent.push(v.name);
        await gate;
      },
    });
    act(() => result.current.setValue('name', 'A'));
    let first!: Promise<boolean>;
    let second!: Promise<boolean>;
    await act(async () => {
      first = result.current.submit();
    });
    act(() => result.current.setValue('name', 'B'));
    await tick(50);
    await act(async () => {
      second = result.current.submit();
      release();
      await Promise.all([first, second]);
    });
    expect(sent).toEqual(['A']);
    expect(sessionStorage.getItem('j')).toBe('{"name":"B"}');
  });
});

describe('useForm: drafts, round 5 (HL-123 to HL-126)', () => {
  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
  });
  const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  it('HL-123: an object made without a prototype is looked inside too, on saving and on restoring', async () => {
    vi.useFakeTimers();
    const { result } = make({ initialValues: { profile: { name: '', password: '' } }, draft: { key: 'n', include: ['profile'], delay: 10 } });
    act(() => result.current.setValue('profile', Object.assign(Object.create(null) as object, { name: 'Ada', password: 'fake-secret' })));
    await tick(50);
    expect(sessionStorage.getItem('n')).toContain('Ada');
    expect(sessionStorage.getItem('n')).not.toContain('fake-secret');
  });

  it('HL-124: a draft whose rows were reordered gives no row another row\'s password', () => {
    sessionStorage.setItem('o', JSON.stringify({ users: [{ id: 2, name: 'B' }, { id: 1, name: 'A' }] }));
    const { result } = make({
      initialValues: { users: [{ id: 1, name: 'A', password: 'A-secret' }, { id: 2, name: 'B', password: 'B-secret' }] },
      draft: { key: 'o', include: ['users'] },
    });
    const users = result.current.getValues().users;
    expect(users.map((u) => u.id)).toEqual([2, 1]);
    expect(JSON.stringify(users)).not.toContain('secret');
  });

  it('HL-124: a row that is the same as the one the form holds keeps its own password', () => {
    sessionStorage.setItem('s', JSON.stringify({ users: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }] }));
    const { result } = make({
      initialValues: { users: [{ id: 1, name: 'A', password: 'A-secret' }, { id: 2, name: 'B', password: 'B-secret' }] },
      draft: { key: 's', include: ['users'] },
    });
    expect(result.current.getValues().users.map((u) => u.password)).toEqual(['A-secret', 'B-secret']);
  });

  it('HL-125: a new delay does not put the stored draft back over newer text', async () => {
    vi.useFakeTimers();
    const h = renderHook((delay: number) => useForm({ initialValues: { title: '' }, draft: { key: 'd', include: ['title'], delay } }), { initialProps: 10 });
    act(() => h.result.current.setValue('title', 'first'));
    await tick(50);
    act(() => h.result.current.setValue('title', 'second'));
    h.rerender(20);
    await tick(50);
    expect(h.result.current.getValue('title')).toBe('second');
    expect(JSON.parse(sessionStorage.getItem('d')!)).toEqual({ title: 'second' });
  });

  it('HL-126: a submit that began under one draft key does not clear the draft of the key in use when it ends', async () => {
    vi.useFakeTimers();
    let release!: () => void;
    const wait = new Promise<void>((r) => (release = r));
    const h = renderHook((key: string) => useForm({ initialValues: { name: '' }, draft: { key, include: ['name'], delay: 10 }, onSubmit: () => wait }), { initialProps: 'A' });
    act(() => h.result.current.setValue('name', 'old'));
    await tick(50);
    let done!: Promise<boolean>;
    await act(async () => {
      done = h.result.current.submit();
    });
    sessionStorage.setItem('B', JSON.stringify({ name: 'old' }));
    h.rerender('B');
    await act(async () => {
      release();
      await done;
    });
    expect(sessionStorage.getItem('B')).toBeTruthy();
    expect(sessionStorage.getItem('A')).toBeNull();
  });
});

describe('useForm: drafts, round 6 (HL-131 to HL-134)', () => {
  afterEach(() => {
    vi.useRealTimers();
    sessionStorage.clear();
  });
  const tick = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

  it('HL-131: a row listed on its own that is another row now gets no password of the one the form holds', () => {
    sessionStorage.setItem('x', JSON.stringify({ 'users.0': { id: 2, name: 'B' } }));
    const { result } = make({
      initialValues: { users: [{ id: 1, name: 'A', password: 'A-secret' }] },
      draft: { key: 'x', include: ['users.0'] },
    });
    const row = result.current.getValues().users[0]!;
    expect(row.id).toBe(2);
    expect(JSON.stringify(row)).not.toContain('secret');
  });

  it('HL-131: a row listed on its own that is the same as the form holds keeps its password', () => {
    sessionStorage.setItem('y', JSON.stringify({ 'users.0': { id: 1, name: 'A' } }));
    const { result } = make({
      initialValues: { users: [{ id: 1, name: 'A', password: 'A-secret' }] },
      draft: { key: 'y', include: ['users.0'] },
    });
    expect(result.current.getValues().users[0]!.password).toBe('A-secret');
  });

  it('HL-132: an object made by a class is looked inside too, on saving', async () => {
    vi.useFakeTimers();
    class Profile {
      constructor(
        public name: string,
        public password: string,
      ) {}
    }
    const { result } = make({ initialValues: { profile: new Profile('', '') }, draft: { key: 'c', include: ['profile'], delay: 10 } });
    act(() => result.current.setValue('profile', new Profile('Ada', 'fake-secret')));
    await tick(50);
    expect(sessionStorage.getItem('c')).toContain('Ada');
    expect(sessionStorage.getItem('c')).not.toContain('fake-secret');
  });

  it('HL-133: more fields listed does not put the stored draft back over newer text, and the newer text is still saved', async () => {
    vi.useFakeTimers();
    const h = renderHook(
      (more: boolean) => useForm({ initialValues: { title: '', other: '' }, draft: { key: 'm', include: more ? ['title', 'other'] : ['title'], delay: 10 } }),
      { initialProps: false },
    );
    act(() => h.result.current.setValue('title', 'old'));
    await tick(50);
    act(() => h.result.current.setValue('title', 'new'));
    h.rerender(true);
    await tick(50);
    expect(h.result.current.getValue('title')).toBe('new');
    expect(JSON.parse(sessionStorage.getItem('m')!).title).toBe('new');
  });

  it.each(['joined', 'off'])('HL-134: a submit that did not start the send cannot clear the draft of the key in use (%s)', async (mode) => {
    let release!: () => void;
    const wait = new Promise<void>((r) => (release = r));
    const sent: string[] = [];
    const h = renderHook(
      (key: string) =>
        useForm({
          initialValues: { name: 'same' },
          ...(key ? { draft: { key, include: ['name'] as const } } : {}),
          onSubmit: async (v) => {
            sent.push(v.name);
            await wait;
          },
        }),
      { initialProps: mode === 'joined' ? 'A' : '' },
    );
    let a!: Promise<boolean>;
    let b: Promise<boolean> | undefined;
    await act(async () => {
      a = h.result.current.submit();
    });
    sessionStorage.setItem('B', JSON.stringify({ name: 'same' }));
    h.rerender('B');
    await act(async () => {
      if (mode === 'joined') b = h.result.current.submit();
      release();
      await Promise.all([a, b]);
    });
    expect(sent).toEqual(['same']);
    expect(sessionStorage.getItem('B')).toBeTruthy();
  });
});
