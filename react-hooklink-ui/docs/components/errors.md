<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Errors

A bound component shows the form's message under the control, in a `<p aria-live="polite">` that is always in the
page, so a message that appears is announced. After a failed submit the form moves focus to the first invalid field.
`ErrorSummary` adds a list at the top of the form; each message is a link to its field.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { ErrorSummary, SubmitButton, TextField } from '@koiwu/react-hooklink-ui/forms';

export function Contact() {
  const form = useForm({
    initialValues: { name: '', email: '' },
    fields: {
      name: { validate: (value) => (value ? undefined : 'Enter your name') },
      email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') },
    },
    onSubmit: () => {},
  });
  return (
    <form {...form.formProps}>
      <ErrorSummary form={form} labels={{ name: 'Name', email: 'Email' }} />
      <TextField form={form} name="name" label="Name" />
      <TextField form={form} name="email" label="Email" />
      <SubmitButton form={form}>Send</SubmitButton>
    </form>
  );
}
```

`SubmitButton` sets `aria-busy` while the form is submitting and ignores presses, but stays focusable: a
`disabled` button would drop the focus the person had.

Every prop and return value: [api.md](../api.md).
