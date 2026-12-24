import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { listOps } from './formLists';
import type { StandardIssue, StandardSchema } from './formStore';
import { useFieldArray } from './useFieldArray';
import { useForm, type FormOptions } from './useForm';

function schema<T extends object>(check: (value: T) => StandardIssue[] | Promise<StandardIssue[]>): StandardSchema<T, T> {
  return {
    '~standard': {
      version: 1,
      vendor: 'test',
      validate: async (value) => {
        const issues = await check(value as T);
        return issues.length > 0 ? { issues } : { value: value as T };
      },
    },
  };
}
const make = <T extends object>(options: FormOptions<T>) => renderHook(() => useForm<T>(options));

describe('whole-form checks', () => {
  type Order = { title: string; rows: { sku: string }[] };
  const order: Order = { title: '', rows: [{ sku: 'ok' }, { sku: 'bad' }, { sku: 'ok' }] };
  const rowSchema = schema<Order>((v) => [
    ...(v.title ? [] : [{ message: 'Title needed', path: ['title'] }]),
    ...v.rows.flatMap((row, i) => (row.sku === 'bad' ? [{ message: 'Bad sku', path: ['rows', i, 'sku'] }] : [])),
  ]);

  it('puts schema issues on nested list items, and keeps them with their items when the list is reordered', async () => {
    const { result } = renderHook(() => {
      const form = useForm<Order>({ initialValues: order, schema: rowSchema });
      return { form, rows: useFieldArray(form, 'rows') };
    });
    await act(async () => void (await result.current.form.validate()));
    expect(result.current.form.errors).toEqual({ title: 'Title needed', 'rows.1.sku': 'Bad sku' });
    act(() => result.current.rows.move(1, 0));
    expect(result.current.form.errors).toEqual({ title: 'Title needed', 'rows.0.sku': 'Bad sku' });
  });

  it('reports an issue with no path, or a path no field can have, as a message for the form', async () => {
    const odd = schema<Order>(() => [
      { message: 'Order is incomplete' },
      { message: 'dotted', path: ['a.b'] },
      { message: 'unsafe', path: ['__proto__', 'x'] },
    ]);
    const { result } = make({ initialValues: order, schema: odd });
    let ok: boolean | undefined;
    await act(async () => void (ok = await result.current.validate()));
    expect(ok).toBe(false);
    expect(result.current.formError).toBe('Order is incomplete');
    expect(result.current.errors).toEqual({});
  });

  it('validate(paths) checks only those fields and leaves the rest alone', async () => {
    const { result } = make({ initialValues: order, schema: rowSchema });
    await act(async () => void (await result.current.validate()));
    act(() => result.current.setValue('title', 'Hello'));
    let ok: boolean | undefined;
    await act(async () => void (ok = await result.current.validate(['title'])));
    expect(ok).toBe(true); // the row problem is outside what was asked
    expect(result.current.errors).toEqual({ 'rows.1.sku': 'Bad sku' }); // and it was not cleared
    await act(async () => void (ok = await result.current.validate(['rows.1.sku'])));
    expect(ok).toBe(false);
  });

  it('a newer check replaces an older one that is still running', async () => {
    let gate!: () => void;
    let first = true;
    const slow = schema<Order>(async () => {
      if (first) {
        first = false;
        await new Promise<void>((resolve) => (gate = resolve));
        return [{ message: 'from the first', path: ['title'] }];
      }
      return [{ message: 'from the second', path: ['title'] }];
    });
    const { result } = make({ initialValues: order, schema: slow });
    let older!: Promise<boolean>;
    act(() => void (older = result.current.validate()));
    await act(async () => void (await result.current.validate()));
    await act(async () => gate());
    expect(await older).toBe(false);
    expect(result.current.errors).toEqual({ title: 'from the second' });
  });
});

describe('field rules for every item of a list', () => {
  type Rows = { rows: { name: string }[] };
  const rows: Rows = { rows: [{ name: 'a' }, { name: 'taken' }, { name: 'b' }] };

  it('runs each item through the async rule when the form is checked, together', async () => {
    const asked: string[] = [];
    const { result } = make({
      initialValues: rows,
      fields: {
        'rows.*.name': {
          validateAsync: async (value) => {
            asked.push(String(value));
            return value === 'taken' ? 'Name taken' : undefined;
          },
        },
      },
    });
    let ok: boolean | undefined;
    await act(async () => void (ok = await result.current.validate()));
    expect(ok).toBe(false);
    expect(asked.sort()).toEqual(['a', 'b', 'taken']);
    expect(result.current.errors).toEqual({ 'rows.1.name': 'Name taken' });
  });

  it('a rule for one exact path wins over a wildcard, and a rejected async rule fails that field only', async () => {
    const { result } = make({
      initialValues: rows,
      fields: {
        'rows.*.name': { validate: () => 'wild' },
        'rows.0.name': { validate: () => undefined, validateAsync: () => Promise.reject(new Error('down')) },
      },
    });
    await act(async () => void (await result.current.validate()));
    expect(result.current.errors['rows.0.name']).toMatch(/could not be checked/i);
    expect(result.current.errors['rows.1.name']).toBe('wild');
  });

  it('a throwing sync rule fails the whole check rather than passing it', async () => {
    const { result } = make({ initialValues: rows, fields: { 'rows.*.name': { validate: () => { throw new Error('x'); } } } });
    let ok: boolean | undefined;
    await act(async () => void (ok = await result.current.validate()));
    expect(ok).toBe(false);
    expect(result.current.formError).toMatch(/could not be checked/i);
  });
});

describe('field names with unusual characters', () => {
  it('keeps keys that look like list notation or escapes apart from lists', async () => {
    type Odd = { 'a[k1]': string; a: string[]; '50%': string; '%2e': string };
    const { result } = make<Odd>({
      initialValues: { 'a[k1]': 'obj', a: ['list'], '50%': 'half', '%2e': 'esc' },
      fields: { 'a[k1]': { validate: () => 'odd key' }, '%2e': { validate: () => 'escaped' } },
    });
    await act(async () => void (await result.current.validate()));
    expect(result.current.errors).toEqual({ 'a[k1]': 'odd key', '%2e': 'escaped' });
    act(() => listOps(result.current.store, 'a').append('more'));
    expect(result.current.errors).toEqual({ 'a[k1]': 'odd key', '%2e': 'escaped' });
    expect(result.current.getValue('50%' as never)).toBe('half');
  });
});

describe('touched and reset', () => {
  it('knows which fields were left, forgets them on reset, and drops them with removed items', () => {
    const { result } = renderHook(() => {
      const form = useForm({ initialValues: { name: '', rows: [{ v: '' }, { v: '' }] } });
      return { form, rows: useFieldArray(form, 'rows') };
    });
    const { store } = result.current.form;
    act(() => result.current.form.field('rows.1.v').onBlur());
    expect(store.isTouched('rows.1.v')).toBe(true);
    expect(store.isTouched('name')).toBe(false);
    act(() => result.current.rows.remove(0));
    expect(store.isTouched('rows.0.v')).toBe(true); // the touched item is now first
    act(() => result.current.rows.remove(0));
    expect(store.isTouched('rows.0.v')).toBe(false);
    act(() => result.current.form.field('name').onBlur());
    act(() => result.current.form.reset());
    expect(store.isTouched('name')).toBe(false);
  });

  it('setError puts a message on any field, and an empty one clears it', () => {
    const { result } = make({ initialValues: { name: '' } });
    act(() => result.current.setError('name', 'Taken'));
    expect(result.current.errors).toEqual({ name: 'Taken' });
    act(() => result.current.setError('name', ''));
    expect(result.current.errors).toEqual({});
    act(() => result.current.setError('name', undefined)); // nothing to clear: no change
    expect(result.current.errors).toEqual({});
  });

  it('keeps nested edits when new initial values arrive', () => {
    type V = { a: { x: string; y: string }; list: string[] };
    const { result, rerender } = renderHook(({ v }) => useForm<V>({ initialValues: v, reinitialize: true }), {
      initialProps: { v: { a: { x: '1', y: '1' }, list: ['p'] } },
    });
    act(() => result.current.setValue('a.x', 'edited'));
    rerender({ v: { a: { x: '2', y: '2' }, list: ['q'] } });
    expect(result.current.getValues()).toEqual({ a: { x: 'edited', y: '2' }, list: ['q'] });
  });

  it('replacing an object or list wholesale drops the keys and messages inside it', async () => {
    const { result } = make<{ rows: { v: string }[]; box: { v: string } }>({
      initialValues: { rows: [{ v: '' }], box: { v: '' } },
      fields: { 'rows.*.v': { validate: () => 'bad' }, 'box.v': { validate: () => 'bad box' } },
    });
    await act(async () => void (await result.current.validate()));
    act(() => result.current.setValue('rows', [{ v: 'x' }, { v: 'y' }]));
    expect(result.current.errors).toEqual({ 'box.v': 'bad box' });
    act(() => result.current.setValue('box', { v: 'new' }));
    expect(result.current.getValue('box.v')).toBe('new');
  });
});

describe('server messages and the values that were sent', () => {
  it('HL-84: a field changed while the async check was running does not get the server message for what was sent', async () => {
    let release!: () => void;
    let sent: unknown;
    const { result } = make<{ name: string }>({
      initialValues: { name: 'ada' },
      fields: { name: { validateAsync: () => new Promise<undefined>((resolve) => (release = () => resolve(undefined))) } },
      onSubmit: (values) => {
        sent = values;
        return { errors: { name: 'Taken' } };
      },
    });
    let done!: Promise<boolean>;
    act(() => void (done = result.current.submit()));
    act(() => result.current.setValue('name', 'grace')); // typed while the check was out
    await act(async () => release());
    await act(async () => void (await done));
    expect(sent).toEqual({ name: 'ada' });
    expect(result.current.errors).toEqual({}); // 'Taken' was about 'ada'
    expect(result.current.droppedErrors).toBe(1);
  });
});

describe('an answer about an old value is not shown on the new one (HL-102)', () => {
  const deferred = () => {
    const waiting: Array<(message: string | undefined) => void> = [];
    return { check: () => new Promise<string | undefined>((resolve) => waiting.push(resolve)), waiting };
  };

  it('a field checked on blur and then corrected is not given the old answer', async () => {
    const slow = deferred();
    const { result } = make<{ name: string }>({ initialValues: { name: '' }, fields: { name: { validateAsync: slow.check } } });
    act(() => result.current.setValue('name', 'ada'));
    act(() => result.current.field('name').onBlur()); // checked: the answer is on its way
    act(() => result.current.setValue('name', 'grace')); // corrected before it came (nothing was wrong yet, so nothing checks again)
    await act(async () => slow.waiting[0]!('Taken')); // the answer, about "ada"
    expect(result.current.errors).toEqual({});
    act(() => result.current.field('name').onBlur());
    await act(async () => slow.waiting[1]!(undefined));
    expect(result.current.errors).toEqual({});
  });

  it('the same value changed and changed back is still the value that was checked', async () => {
    const slow = deferred();
    const { result } = make<{ name: string }>({ initialValues: { name: '' }, fields: { name: { validateAsync: slow.check } } });
    act(() => result.current.setValue('name', 'ada'));
    act(() => result.current.field('name').onBlur());
    act(() => result.current.setValue('name', 'grace'));
    act(() => result.current.setValue('name', 'ada'));
    await act(async () => slow.waiting[0]!('Taken'));
    expect(result.current.errors).toEqual({ name: 'Taken' });
  });

  it('a whole-form check that finds an old answer for a field typed in meanwhile does not show it', async () => {
    const slow = deferred();
    const { result } = make<{ name: string; email: string }>({
      initialValues: { name: 'ada', email: '' },
      fields: { name: { validateAsync: slow.check }, email: { validate: (v) => (v ? undefined : 'Email needed') } },
    });
    let done!: Promise<boolean>;
    act(() => void (done = result.current.validate()));
    act(() => result.current.setValue('name', 'grace'));
    await act(async () => slow.waiting[0]!('Taken'));
    await act(async () => void (await done));
    expect(result.current.errors).toEqual({ email: 'Email needed' }); // not "name: Taken"
  });

  it('asked for some fields, an answer for a field that changed is not shown either', async () => {
    const slow = deferred();
    const { result } = make<{ name: string }>({ initialValues: { name: 'ada' }, fields: { name: { validateAsync: slow.check } } });
    let done!: Promise<boolean>;
    act(() => void (done = result.current.validate(['name'])));
    act(() => result.current.setValue('name', 'grace'));
    await act(async () => slow.waiting[0]!('Taken'));
    await act(async () => void (await done));
    expect(result.current.errors).toEqual({});
  });

  it('a whole-form check does not wipe the message a change made while it ran', async () => {
    const slow = deferred();
    const { result } = make<{ name: string }>({
      initialValues: { name: 'ada' },
      validateOn: 'change',
      fields: { name: { validate: (v) => ((v as string).includes('!') ? 'No symbols' : undefined), validateAsync: slow.check } },
    });
    let done!: Promise<boolean>;
    act(() => void (done = result.current.validate()));
    act(() => result.current.setValue('name', 'ada!')); // checked on change: refused at once
    expect(result.current.errors).toEqual({ name: 'No symbols' });
    await act(async () => slow.waiting[0]!(undefined)); // the whole-form check found "ada" fine
    await act(async () => void (await done));
    expect(result.current.errors).toEqual({ name: 'No symbols' });
  });

  it('a field that did not change still gets its answer, and a field that was removed is left alone', async () => {
    const slow = deferred();
    const { result } = make<{ name: string; other: string }>({ initialValues: { name: 'ada', other: 'x' }, fields: { name: { validateAsync: slow.check } } });
    let done!: Promise<boolean>;
    act(() => void (done = result.current.validate()));
    act(() => result.current.setValue('other', 'y')); // another field
    await act(async () => slow.waiting[0]!('Taken'));
    await act(async () => void (await done));
    expect(result.current.errors).toEqual({ name: 'Taken' });
  });
});

describe('what a check finds is shown, unless something newer was said (HL-110)', () => {
  const deferred = () => {
    const waiting: Array<(message: string | undefined) => void> = [];
    return { check: () => new Promise<string | undefined>((resolve) => waiting.push(resolve)), waiting };
  };

  it('a field that has no key in the values still gets its message', async () => {
    const { result } = make<{ name?: string; age?: number }>({
      initialValues: {},
      fields: { name: { validate: (v) => (v ? undefined : 'Name needed') }, age: { validate: (v) => (v === undefined ? 'Age needed' : undefined) } },
    });
    let ok: boolean | undefined;
    await act(async () => void (ok = await result.current.validate()));
    expect(ok).toBe(false);
    expect(result.current.errors).toEqual({ name: 'Name needed', age: 'Age needed' });
  });

  it('the same inside an object, in a list item, for some fields only, and on submit', async () => {
    type Values = { user: { email?: string }; rows: Array<{ sku?: string }> };
    const onSubmit = vi.fn();
    const { result } = make<Values>({
      initialValues: { user: {}, rows: [{}, { sku: 'x' }] },
      fields: { 'user.email': { validate: (v) => (v ? undefined : 'Email needed') }, 'rows.*.sku': { validate: (v) => (v ? undefined : 'Sku needed') } },
      onSubmit,
    });
    await act(async () => void (await result.current.validate(['user.email'])));
    expect(result.current.errors).toEqual({ 'user.email': 'Email needed' });
    await act(async () => void (await result.current.submit()));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(result.current.errors).toEqual({ 'user.email': 'Email needed', 'rows.0.sku': 'Sku needed' });
  });

  it('a message set by hand while a whole-form check ran is kept, on any field', async () => {
    const slow = deferred();
    const { result } = make<{ name: string; email: string }>({ initialValues: { name: 'ada', email: 'a@b.c' }, fields: { name: { validateAsync: slow.check } } });
    let done!: Promise<boolean>;
    act(() => void (done = result.current.validate()));
    act(() => result.current.setError('email', 'Already registered')); // another field
    act(() => result.current.setError('name', 'The server says no')); // the field being checked
    await act(async () => slow.waiting[0]!('Taken'));
    await act(async () => void (await done));
    expect(result.current.errors).toEqual({ email: 'Already registered', name: 'The server says no' });
  });

  it('a message set by hand while one field was checked is kept', async () => {
    const slow = deferred();
    const { result } = make<{ name: string }>({ initialValues: { name: 'ada' }, fields: { name: { validateAsync: slow.check } } });
    act(() => result.current.field('name').onBlur());
    act(() => result.current.setError('name', 'The server says no'));
    await act(async () => slow.waiting[0]!(undefined));
    expect(result.current.errors).toEqual({ name: 'The server says no' });
  });

  it('a form is not valid, and is not submitted, while a message set by hand stands on a field it checked', async () => {
    const slow = deferred();
    const onSubmit = vi.fn();
    const { result } = make<{ name: string; email: string }>({ initialValues: { name: 'ada', email: 'a@b.c' }, fields: { name: { validateAsync: slow.check } }, onSubmit });
    let ok: boolean | undefined;
    let done!: Promise<boolean>;
    act(() => void (done = result.current.validate()));
    act(() => result.current.setError('email', 'Already registered'));
    await act(async () => slow.waiting[0]!(undefined)); // the check itself found nothing
    await act(async () => void (ok = await done));
    expect(ok).toBe(false);
    expect(result.current.errors).toEqual({ email: 'Already registered' });
    // the same through submit
    act(() => void (done = result.current.submit()));
    act(() => result.current.setError('email', 'Already registered again'));
    await act(async () => slow.waiting[1]!(undefined));
    await act(async () => void (await done));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('only the fields that were asked for count: a message on another field does not fail a check of one', async () => {
    const slow = deferred();
    const { result } = make<{ name: string; email: string }>({ initialValues: { name: 'ada', email: 'a@b.c' }, fields: { name: { validateAsync: slow.check } } });
    let ok: boolean | undefined;
    let done!: Promise<boolean>;
    act(() => void (done = result.current.validate(['name'])));
    act(() => result.current.setError('email', 'Elsewhere'));
    await act(async () => slow.waiting[0]!(undefined));
    await act(async () => void (ok = await done));
    expect(ok).toBe(true);
    act(() => void (done = result.current.validate(['name'])));
    act(() => result.current.setError('name', 'Said by hand'));
    await act(async () => slow.waiting[1]!(undefined));
    await act(async () => void (ok = await done));
    expect(ok).toBe(false);
  });

  it('a message that was there before the check is replaced by what the check finds', async () => {
    const { result } = make<{ name: string }>({ initialValues: { name: 'ada' }, fields: { name: { validate: () => undefined } } });
    act(() => result.current.setError('name', 'Old'));
    await act(async () => void (await result.current.validate()));
    expect(result.current.errors).toEqual({});
  });
});
