import { useForm } from '@koiwu/react-hooklink';
import { PasswordField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function SetPassword() {
  const form = useForm({ initialValues: { password: '' }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      <PasswordField form={form} name="password" label="New password" autoComplete="new-password" />
      <button>Save</button>
    </form>
  );
}
