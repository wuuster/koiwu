import { useForm } from '@koiwu/react-hooklink';
import { Select } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Plan() {
  const form = useForm({ initialValues: { plan: '' }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      <Select
        form={form}
        name="plan"
        label="Plan"
        placeholder="Choose a plan"
        options={[
          { value: 'free', label: 'Free' },
          { value: 'team', label: 'Team' },
        ]}
      />
      <button>Save</button>
    </form>
  );
}
