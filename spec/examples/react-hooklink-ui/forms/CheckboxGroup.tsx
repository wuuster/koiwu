import { useForm } from '@koiwu/react-hooklink';
import { CheckboxGroup } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Pizza() {
  const form = useForm({ initialValues: { toppings: [] as string[] }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      <CheckboxGroup
        form={form}
        name="toppings"
        label="Toppings"
        options={[
          { value: 'basil', label: 'Basil' },
          { value: 'olives', label: 'Olives' },
        ]}
      />
      <button>Save</button>
    </form>
  );
}
