import { useForm } from '@koiwu/react-hooklink';
import { TextField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Profile() {
  const form = useForm({ initialValues: { name: '' }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      <TextField form={form} name="name" label="Name" autoComplete="name" />
      <button>Save</button>
    </form>
  );
}
