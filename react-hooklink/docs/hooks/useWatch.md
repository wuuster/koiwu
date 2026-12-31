<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useWatch

Reads values from a form and renders again when they change. Give it a path to watch one field, and it renders again for that field alone.

```tsx
import { useForm, useWatch } from '@koiwu/react-hooklink';

export function Greeting() {
  const form = useForm({ initialValues: { name: '' } });
  const name = useWatch(form, 'name');

  return (
    <>
      <input aria-label="Name" {...form.field('name')} />
      <p>{name ? `Hello, ${name}` : 'Type your name'}</p>
    </>
  );
}
```

Read [Forms hooks](../forms.md#forms) first: it holds what every hook in this group shares.

Every prop and return value: [api.md](../api.md).
