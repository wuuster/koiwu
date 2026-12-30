import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { StrictMode, useRef, useSyncExternalStore } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { listOps } from './formLists';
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
    act(() => listOps(result.current.store, 'rows').remove(0));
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
    act(() => listOps(result.current.store, 'rows').swap(0, 2)); // c, b, a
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
    expect(() => listOps(result.current.store, 'a').append(1)).toThrow(FormPathError);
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

describe('a field left by pressing on something else', () => {
  // A message that appears between the press and the release can move the button being clicked, and the click is lost.
  const field = () => {
    const made = make({ initialValues: { name: '' }, fields: { name: { validate: (v: unknown) => (v ? undefined : 'Name is required') } } });
    const input = document.body.appendChild(document.createElement('input'));
    act(() => made.result.current.field('name').ref(input));
    return made;
  };
  const press = () => fireEvent.pointerDown(document.body);
  const release = () => act(async () => void fireEvent.pointerUp(document.body));
  const later = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 5)));

  it('is checked once the pointer is up, and after the click', async () => {
    const { result } = field();
    press();
    act(() => result.current.field('name').onBlur());
    await later();
    expect(result.current.errors).toEqual({});
    let atClick: unknown;
    const clicked = () => void (atClick = result.current.errors.name);
    document.addEventListener('click', clicked);
    // a browser sends the click in the same task as the release
    act(() => {
      fireEvent.pointerUp(document.body);
      fireEvent.click(document.body);
    });
    await later();
    document.removeEventListener('click', clicked);
    expect(atClick).toBeUndefined();
    expect(result.current.errors.name).toBe('Name is required');
  });

  it('is checked after a tap, whose mouse events come later than its pointer events', async () => {
    const { result } = field();
    press();
    await release();
    await later();
    fireEvent.mouseDown(document.body);
    act(() => result.current.field('name').onBlur());
    await later();
    expect(result.current.errors).toEqual({});
    act(() => void fireEvent.mouseUp(document.body));
    await later();
    expect(result.current.errors.name).toBe('Name is required');
  });

  it('is forgotten when the field, or what holds it, is reset before the release', async () => {
    const { result } = field();
    press();
    act(() => result.current.field('name').onBlur());
    act(() => result.current.resetField('name'));
    await release();
    await later();
    expect(result.current.errors).toEqual({});
  });

  it('waits for the next release when another press has begun', async () => {
    const { result } = field();
    press();
    act(() => result.current.field('name').onBlur());
    act(() => {
      fireEvent.pointerUp(document.body);
      fireEvent.pointerDown(document.body);
    });
    await later();
    expect(result.current.errors).toEqual({});
    await release();
    await later();
    expect(result.current.errors.name).toBe('Name is required');
  });

  it('is checked when the release was never heard and the pointer then moves with nothing pressed', async () => {
    const { result } = field();
    press();
    act(() => result.current.field('name').onBlur());
    act(() => void fireEvent.pointerMove(document.body, { buttons: 1 }));
    await later();
    expect(result.current.errors).toEqual({});
    act(() => void fireEvent.pointerMove(document.body, { buttons: 0 }));
    await later();
    expect(result.current.errors.name).toBe('Name is required');
  });

  it('follows the pointer in the document the input is in', async () => {
    const made = make({ initialValues: { name: '' }, fields: { name: { validate: (v: unknown) => (v ? undefined : 'Name is required') } } });
    const frame = document.body.appendChild(document.createElement('iframe'));
    const inner = frame.contentDocument!;
    act(() => made.result.current.field('name').ref(inner.body.appendChild(inner.createElement('input'))));
    act(() => void fireEvent.pointerDown(inner.body));
    act(() => made.result.current.field('name').onBlur());
    await later();
    expect(made.result.current.errors).toEqual({});
    act(() => void fireEvent.pointerUp(inner.body));
    await later();
    expect(made.result.current.errors.name).toBe('Name is required');
    frame.remove();
  });

  it('is checked once when a change checks it before the release', async () => {
    const validate = vi.fn((v: unknown) => (v ? undefined : 'Name is required'));
    const { result } = make({ initialValues: { name: '' }, validateOn: 'change', fields: { name: { validate } } });
    const input = document.body.appendChild(document.createElement('input'));
    act(() => result.current.field('name').ref(input));
    press();
    act(() => result.current.field('name').onBlur());
    await act(async () => result.current.setValue('name', 'Ada'));
    await release();
    await later();
    expect(validate).toHaveBeenCalledTimes(1);
  });

  it('is not checked when the whole form has gone before the release', async () => {
    const validate = vi.fn(() => undefined);
    const made = make({ initialValues: { name: '' }, fields: { name: { validate } } });
    act(() => made.result.current.field('name').ref(document.body.appendChild(document.createElement('input'))));
    press();
    act(() => made.result.current.field('name').onBlur());
    made.unmount();
    await release();
    await later();
    expect(validate).not.toHaveBeenCalled();
  });

  it('is checked at once without a pointer, and when the press is cancelled', async () => {
    const { result } = field();
    act(() => result.current.field('name').onBlur());
    await settle();
    expect(result.current.errors.name).toBe('Name is required');
    act(() => result.current.reset());
    press();
    act(() => result.current.field('name').onBlur());
    act(() => void fireEvent.pointerCancel(document.body));
    await later();
    expect(result.current.errors.name).toBe('Name is required');
  });

  it('is not checked when what was clicked reset the form', async () => {
    const { result } = field();
    press();
    act(() => result.current.field('name').onBlur());
    await release();
    act(() => result.current.reset());
    await later();
    expect(result.current.errors).toEqual({});
  });
});
