import { useForm } from '@koiwu/react-hooklink';
import { ErrorSummary, TextField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Subscribe() {
  const form = useForm({
    initialValues: { email: '' },
    fields: { email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') } },
    onSubmit: (values) => console.log(values),
  });
  return (
    <form {...form.formProps}>
      <ErrorSummary form={form} title="Check these fields" labels={{ email: 'Email' }} />
      <TextField form={form} name="email" type="email" label="Email" />
      <button>Subscribe</button>
    </form>
  );
}
