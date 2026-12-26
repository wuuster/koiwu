import { useForm } from '@koiwu/react-hooklink';
import { Switch } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Alerts() {
  const form = useForm({ initialValues: { emails: true }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      <Switch form={form} name="emails" label="Email me about new orders" />
      <button>Save</button>
    </form>
  );
}
