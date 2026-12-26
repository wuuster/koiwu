import { useForm } from '@koiwu/react-hooklink';
import { Combobox } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Country() {
  const form = useForm({ initialValues: { country: '' }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      <Combobox
        form={form}
        name="country"
        label="Country"
        options={[
          { value: 'fr', label: 'France' },
          { value: 'gh', label: 'Ghana' },
        ]}
      />
      <button>Save</button>
    </form>
  );
}
