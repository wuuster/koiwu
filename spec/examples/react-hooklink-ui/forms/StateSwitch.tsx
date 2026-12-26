import { useForm } from '@koiwu/react-hooklink';
import { StateSwitch } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Status() {
  const form = useForm({ initialValues: { status: 'open' }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      {/* For 2 to 7 choices; use a Select or RadioGroup for more. */}
      <StateSwitch
        form={form}
        name="status"
        label="Status"
        options={[
          { value: 'open', label: 'Open' },
          { value: 'closed', label: 'Closed' },
        ]}
      />
      <button>Save</button>
    </form>
  );
}
