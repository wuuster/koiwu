import { useFieldArray, useForm } from '@koiwu/react-hooklink';

export type Invoice = { customer: string; lines: { description: string; amount: string }[] };

export function InvoiceForm({ onSubmit }: { onSubmit: (values: Invoice) => void }) {
  const form = useForm<Invoice>({
    initialValues: { customer: '', lines: [{ description: '', amount: '' }] },
    fields: {
      customer: { validate: (value) => (String(value).trim() ? undefined : 'Enter a customer') },
      'lines.*.amount': { validate: (value) => (/^\d+(\.\d{1,2})?$/.test(String(value)) ? undefined : 'Enter an amount') },
    },
    onSubmit: (values) => onSubmit(values),
  });
  const lines = useFieldArray(form, 'lines');

  return (
    <form {...form.formProps}>
      <label>
        Customer
        <input {...form.field('customer')} />
      </label>
      <p {...form.errorProps('customer')}>{form.errors.customer}</p>
      {lines.items.map((item) => (
        <fieldset key={item.key}>
          <label>
            Description {item.index + 1}
            <input {...form.field(`lines.${item.index}.description`)} />
          </label>
          <label>
            Amount {item.index + 1}
            <input inputMode="decimal" {...form.field(`lines.${item.index}.amount`)} />
          </label>
          <p {...form.errorProps(`lines.${item.index}.amount`)}>{form.errors[`lines.${item.index}.amount`]}</p>
          <button type="button" onClick={() => lines.remove(item.index)}>
            Remove line {item.index + 1}
          </button>
        </fieldset>
      ))}
      <button type="button" onClick={() => lines.append({ description: '', amount: '' })}>
        Add line
      </button>
      <button type="submit">Send invoice</button>
    </form>
  );
}
