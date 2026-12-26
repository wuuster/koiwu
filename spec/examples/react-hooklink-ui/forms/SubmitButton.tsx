import { useForm } from '@koiwu/react-hooklink';
import { SubmitButton, TextField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Invite() {
  const form = useForm({ initialValues: { email: '' }, onSubmit: (values) => console.log(values) });
  return (
    <form {...form.formProps}>
      <TextField form={form} name="email" type="email" label="Email" />
      {/* It says it is busy while onSubmit runs, so it isn't pressed twice. */}
      <SubmitButton form={form}>Send invite</SubmitButton>
    </form>
  );
}
