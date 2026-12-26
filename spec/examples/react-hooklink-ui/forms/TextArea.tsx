import { useForm } from '@koiwu/react-hooklink';
import { TextArea } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Notes() {
  const form = useForm({ initialValues: { notes: '' }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      <TextArea form={form} name="notes" label="Notes" rows={4} />
      <button>Save</button>
    </form>
  );
}
