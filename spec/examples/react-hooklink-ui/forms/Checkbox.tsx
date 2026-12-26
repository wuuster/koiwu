import { useForm } from '@koiwu/react-hooklink';
import { Checkbox } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Terms() {
  const form = useForm({ initialValues: { agree: false }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      <Checkbox form={form} name="agree" label="I accept the terms" />
      <button>Save</button>
    </form>
  );
}
