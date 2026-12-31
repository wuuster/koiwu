# Payments with typed validation

Use decimal strings throughout. This form accepts nonnegative US dollar amounts with at most two decimal places. The first validator argument is `unknown`. Read a fixed field through the typed second argument and narrow the first argument for a wildcard path.

```tsx
import { useFieldArray, useForm, useWatch } from '@koiwu/react-hooklink';
import { CurrencyField, ErrorSummary, SubmitButton, TextField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';

type Invoice = { email: string; confirm: string; lines: { amount: string }[] };

function cents(text: unknown) {
  if (typeof text !== 'string' || !/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  return BigInt(whole + fraction.padEnd(2, '0'));
}

export function Payments({ save }: { save: (invoice: Invoice) => Promise<boolean> }) {
  const form = useForm<Invoice>({
    initialValues: { email: '', confirm: '', lines: [{ amount: '' }] },
    fields: {
      email: { validate: (_, v) => v.email.includes('@') ? undefined : 'Enter an email address' },
      confirm: { validate: (_, v) => v.email === v.confirm ? undefined : 'Addresses differ' },
      'lines.*.amount': { validate: value => cents(value) === null ? 'Enter a dollar amount' : undefined },
    },
    onSubmit: async invoice => {
      if (!(await save(invoice))) return { formError: 'Could not save the invoice' };
    },
  });
  const lines = useFieldArray(form, 'lines');
  const amounts = useWatch(form, 'lines').map(line => cents(line.amount));
  const total = amounts.reduce<bigint>((sum, n) => sum + (n ?? 0n), 0n);
  return (
    <form {...form.formProps}>
      <ErrorSummary form={form} />
      <TextField form={form} name="email" label="Email" type="email" />
      <TextField form={form} name="confirm" label="Repeat email" type="email" />
      {lines.items.map(({ key, index }) => (
        <CurrencyField key={key} form={form} name={`lines.${index}.amount`}
          label={`Amount ${index + 1}`} currency="USD" locale="en-US" />
      ))}
      <button type="button" onClick={() => lines.append({ amount: '' })}>Add payment</button>
      <output>{amounts.includes(null) ? 'Complete all amounts' :
        `Total $${total / 100n}.${String(total % 100n).padStart(2, '0')}`}</output>
      <SubmitButton form={form}>Save invoice</SubmitButton>
      <button type="button" onClick={() => form.reset()}>Reset</button>
    </form>
  );
}
```

Keep amounts as strings when saving JSON. For a CSV with signed amounts and exact group totals, see [linked views](linked-view.md).
