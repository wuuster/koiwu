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

Every prop and return value: [api.md](../api.md).
