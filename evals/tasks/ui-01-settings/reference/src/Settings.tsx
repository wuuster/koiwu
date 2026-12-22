import { useForm } from '@koiwu/react-hooklink';
import { ErrorSummary, Select, SubmitButton, Switch } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';

type Values = { notifications: boolean; language: string };

export function Settings({ onSave }: { onSave: (values: Values) => void }) {
  const form = useForm<Values>({
    initialValues: { notifications: true, language: '' },
    fields: { language: { validate: (value) => (value ? undefined : 'Choose a language') } },
    onSubmit: (values) => onSave(values),
  });
  return (
    <form {...form.formProps}>
      <ErrorSummary form={form} labels={{ language: 'Language' }} />
      <Switch form={form} name="notifications" label="Email notifications" />
      <Select
        form={form}
        name="language"
        label="Language"
        placeholder="Choose…"
        required
        options={[
          { value: 'en', label: 'English' },
          { value: 'fr', label: 'French' },
          { value: 'de', label: 'German' },
        ]}
      />
      <SubmitButton form={form}>Save settings</SubmitButton>
    </form>
  );
}
