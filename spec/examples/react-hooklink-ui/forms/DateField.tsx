import { useForm } from '@koiwu/react-hooklink';
import { DateField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Deadline() {
  const form = useForm({ initialValues: { due: '' }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      <DateField form={form} name="due" label="Due date" min="2026-01-01" />
      <button>Save</button>
    </form>
  );
}
