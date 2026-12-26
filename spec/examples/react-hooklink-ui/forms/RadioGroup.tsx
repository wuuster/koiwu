import { useForm } from '@koiwu/react-hooklink';
import { RadioGroup } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Delivery() {
  const form = useForm({ initialValues: { delivery: 'post' }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      <RadioGroup
        form={form}
        name="delivery"
        label="Delivery"
        options={[
          { value: 'post', label: 'Post' },
          { value: 'pickup', label: 'Pick up' },
        ]}
      />
      <button>Save</button>
    </form>
  );
}
