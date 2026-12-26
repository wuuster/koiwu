import { useForm } from '@koiwu/react-hooklink';
import { Slider } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Volume() {
  const form = useForm({ initialValues: { volume: 40 }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      <Slider form={form} name="volume" label="Volume" min={0} max={100} formatValue={(v) => `${v}%`} />
      <button>Save</button>
    </form>
  );
}
