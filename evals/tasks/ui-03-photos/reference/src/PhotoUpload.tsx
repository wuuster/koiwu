import { useForm } from '@koiwu/react-hooklink';
import { FileDrop, SubmitButton } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';

export function PhotoUpload({ onSubmit }: { onSubmit: (photos: File[]) => void }) {
  const form = useForm<{ photos: File[] }>({ initialValues: { photos: [] }, onSubmit: (values) => onSubmit(values.photos) });
  return (
    <form {...form.formProps}>
      <FileDrop form={form} name="photos" label="Photos" accept="image/*" multiple maxFiles={3} maxSize={2_000_000} />
      <SubmitButton form={form}>Upload</SubmitButton>
    </form>
  );
}
