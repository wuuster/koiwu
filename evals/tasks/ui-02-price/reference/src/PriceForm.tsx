import { useForm } from '@koiwu/react-hooklink';
import { CurrencyField, SubmitButton, TextField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';

type Values = { name: string; price: string };

export function PriceForm({ onSubmit }: { onSubmit: (values: Values) => void }) {
  const form = useForm<Values>({ initialValues: { name: '', price: '' }, onSubmit: (values) => onSubmit(values) });
  return (
    <form {...form.formProps}>
      <TextField form={form} name="name" label="Product name" />
      <CurrencyField form={form} name="price" label="Price" currency="USD" locale="en-US" />
      <SubmitButton form={form}>Save</SubmitButton>
    </form>
  );
}
