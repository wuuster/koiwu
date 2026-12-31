# Recipes

Hooks used together for common jobs. Every example type checks against this version of the package.

## A search box that waits for typing and keeps the query in the URL

`useURLState` keeps the query shareable as a link, and `useDebounce` waits until typing stops, so each key press is not a search.

```tsx
import { useEffect, useState } from 'react';
import { useDebounce, useEventCallback, useURLState } from '@koiwu/react-hooklink';

export function Search({ onSearch }: { onSearch: (query: string) => void }) {
  const [saved, setSaved] = useURLState('q', '');
  const [text, setText] = useState(saved);
  const query = useDebounce(text, 300);
  const search = useEventCallback(onSearch);

  useEffect(() => {
    setSaved(query);
    search(query);
  }, [query, setSaved, search]);

  return (
    <label>
      Search
      <input type="search" value={text} onChange={(event) => setText(event.target.value)} />
    </label>
  );
}
```

## A theme from the system, or from what the person chose, that renders on the server

The server cannot know the colour scheme, so `useMediaQuery` gets the server's answer as its second argument. The saved choice wins once there is one.

```tsx
import { useLocalStorage, useMediaQuery } from '@koiwu/react-hooklink';

type Theme = 'light' | 'dark';

export function useTheme() {
  const prefersDark = useMediaQuery('(prefers-color-scheme: dark)', false);
  const [chosen, setChosen] = useLocalStorage<Theme | null>('theme', null);
  const theme: Theme = chosen ?? (prefersDark ? 'dark' : 'light');
  return { theme, setTheme: setChosen };
}
```

## A large form, with one component per field

`useField` renders only its own field, so typing in one input does not render the whole form.

```tsx
import { useField, useForm, type Form } from '@koiwu/react-hooklink';

type Address = { street: string; city: string; postcode: string };

function Input({ form, name, label }: { form: Form<Address>; name: keyof Address; label: string }) {
  const field = useField(form, name);
  return (
    <>
      <label htmlFor={form.fieldId(name)}>{label}</label>
      <input {...field.props} />
      <p {...field.errorProps}>{field.error}</p>
    </>
  );
}

export function AddressForm({ onSave }: { onSave: (address: Address) => void }) {
  const form = useForm<Address>({
    initialValues: { street: '', city: '', postcode: '' },
    fields: { postcode: { validate: (value) => (/^\d{5}$/.test(String(value)) ? undefined : 'Enter 5 digits') } },
    onSubmit: (values) => onSave(values),
  });
  return (
    <form {...form.formProps}>
      <Input form={form} name="street" label="Street" />
      <Input form={form} name="city" label="City" />
      <Input form={form} name="postcode" label="Postcode" />
      <button type="submit">Save</button>
    </form>
  );
}
```

## A form with a list of items

See [`useFieldArray`](hooks/useFieldArray.md). Give every item's field the same rule with a `*` path, and key each item by `item.key`:

```tsx
import { useFieldArray, useForm } from '@koiwu/react-hooklink';

type Order = { items: { sku: string; quantity: string }[] };

export function OrderForm() {
  const form = useForm<Order>({
    initialValues: { items: [{ sku: '', quantity: '1' }] },
    fields: { 'items.*.quantity': { validate: (value) => (/^[1-9]\d*$/.test(String(value)) ? undefined : 'Enter a whole number') } },
  });
  const items = useFieldArray(form, 'items');
  return (
    <form {...form.formProps}>
      {items.items.map((item) => (
        <div key={item.key}>
          <input aria-label={`SKU ${item.index + 1}`} {...form.field(`items.${item.index}.sku`)} />
          <input aria-label={`Quantity ${item.index + 1}`} {...form.field(`items.${item.index}.quantity`)} />
          <p {...form.errorProps(`items.${item.index}.quantity`)}>{form.errors[`items.${item.index}.quantity`]}</p>
        </div>
      ))}
      <button type="button" onClick={() => items.append({ sku: '', quantity: '1' })}>
        Add an item
      </button>
    </form>
  );
}
```

For a fixed path, read the typed second argument, as in `validate: (_, order) => order.items.length ? undefined : 'Add an item'`. The first argument has type `unknown`, even with `useForm<Order>`. For wildcard quantities, check `typeof value === 'string'` before calling string methods. The UI package's `docs/payments.md` adds cross-field checks, exact totals, server errors and reset.

## A custom modal

Prefer a native `<dialog>`. When you cannot use one, [Accessibility hooks](accessibility.md) has the full modal: `useFocusTrap`, `useInert`, `useScrollLock` and `useKeyStroke('esc', ...)` on one element.
