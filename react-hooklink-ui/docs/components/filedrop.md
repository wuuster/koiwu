<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# FileDrop

A real `<button>` (always there, so nobody has to drag) next to an area that takes dropped files. Files are held
as a `File[]`; with `multiple`, new files are added to the ones already chosen (the same file is not added twice),
and without it a new file replaces the old. Each file is listed with its size and a remove button, and focus goes
back to the choose button after one is removed.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { FileDrop } from '@koiwu/react-hooklink-ui/forms';

export function Photos() {
  const form = useForm<{ photos: File[] }>({ initialValues: { photos: [] }, onSubmit: () => {} });
  return (
    <form {...form.formProps}>
      <FileDrop form={form} name="photos" label="Photos" accept="image/*" multiple maxSize={5_000_000} maxFiles={4} hint="PNG or JPG, up to 5 MB each" />
    </form>
  );
}
```

`accept`, `maxSize` and `maxFiles` turn files away with a message (and `onReject`, for your own handling); the
message words are `formatReject`, `buttonLabel`, `dropLabel`, `removeLabel` and `filesLabel`, so it can be
translated. **This checks files for the person's benefit, not for your security**: a browser can be made to send
anything, so check type and size again on the server. Files are compared by identity (the same `File` object), so the field counts as
changed whenever it holds different `File` objects than it started with.

Every prop and return value: [api.md](../api.md).
