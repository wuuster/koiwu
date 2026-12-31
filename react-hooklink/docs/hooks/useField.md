<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useField

One field, reading and re-rendering on its own. Use it in a small component for each input of a large form, so that the form component does not render when a field changes. `props` goes on a native input, `errorProps` on the element that shows the message.

```tsx
import { useField, type Form } from '@koiwu/react-hooklink';

type Profile = { name: string; city: string };

export function TextInput({ form, name, label }: { form: Form<Profile>; name: 'name' | 'city'; label: string }) {
  const field = useField(form, name);

  return (
    <label>
      {label}
      <input {...field.props} />
      <span {...field.errorProps}>{field.error}</span>
    </label>
  );
}
```

It also returns `value`, `touched`, `dirty`, `setValue` and `blur`.

Read [Forms hooks](../forms.md#forms) first: it holds what every hook in this group shares.

Every prop and return value: [api.md](../api.md).
