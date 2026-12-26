import { useForm } from '@koiwu/react-hooklink';
import { FileDrop } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function Upload() {
  const form = useForm({ initialValues: { photos: [] as File[] }, onSubmit: (saved) => console.log(saved) });
  return (
    <form {...form.formProps}>
      {/* The server checks the type and size again. */}
      <FileDrop form={form} name="photos" label="Photos" accept="image/*" multiple maxSize={5 * 1024 * 1024} maxFiles={4} />
      <button>Save</button>
    </form>
  );
}
