import { useForm } from '@koiwu/react-hooklink';
import { NumberField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Booking() {
  const form = useForm({ initialValues: { seats: 1 }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      <NumberField form={form} name="seats" label="Seats" min={1} max={50} />
      <button>Save</button>
    </form>
  );
}
