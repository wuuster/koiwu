import { useForm } from '@koiwu/react-hooklink';
import { CurrencyField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Payment() {
  const form = useForm({ initialValues: { amount: '' }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      {/* The value is decimal text such as "12.50", never a float. */}
      <CurrencyField form={form} name="amount" label="Amount" currency="EUR" />
      <button>Save</button>
    </form>
  );
}
