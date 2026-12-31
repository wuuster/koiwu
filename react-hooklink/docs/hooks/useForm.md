<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useForm

Takes the initial values and, if you like, a schema, checks for single fields and an `onSubmit`. `form.field(path)` gives the props for an input: `name`, `id`, `value`, `onChange` (it takes an event or a value), `onBlur`, a `ref` (so a failed submit can focus the first invalid field in page order) and, while the field shows a message, `aria-invalid` and `aria-describedby`. Spread `form.errorProps(path)` on the element that shows the message, and `form.formProps` on the `<form>`.

```tsx
import { useForm } from '@koiwu/react-hooklink';

type Signup = { email: string; password: string; agree: boolean };

export function SignupForm() {
  const form = useForm<Signup>({
    initialValues: { email: '', password: '', agree: false },
    fields: {
      email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') },
    },
    onSubmit: async (values, { signal }) => {
      const response = await fetch('/api/signup', { method: 'POST', body: JSON.stringify(values), signal });
      if (!response.ok) return { formError: 'We could not sign you up. Try again.' };
    },
  });

  return (
    <form {...form.formProps}>
      <label>
        Email
        <input type="email" {...form.field('email')} />
      </label>
      <p {...form.errorProps('email')}>{form.errors.email}</p>

      <label>
        Password
        <input type="password" {...form.field('password')} />
      </label>

      <label>
        <input type="checkbox" {...form.field('agree', { type: 'checkbox' })} />I agree
      </label>

      {form.formError && <p role="alert">{form.formError}</p>}
      <button disabled={form.submitting}>Sign up</button>
    </form>
  );
}
```

Details worth knowing:

- **Checking order.** A field's own `validate` runs first, then the schema's issues for that field, then `validateAsync`, and only if the others found nothing. `fields` keys may use `*` for each item of a list: `'payments.*.amount'`.
- **Late answers.** Each field's checks are numbered, and a late answer for an older value is dropped. A message you set by hand with `setError` while a check was running is kept: the check never replaces something newer than itself, whether it checks one field or the whole form, and while it stands the check (and so a submit) does not pass. A required-field message is shown for a field the values do not have yet, too. Submitting checks everything again and ignores earlier checks that are still running.
- **Submitting.** One submit runs at a time. If a field is invalid, `onSubmit` is not called and the first invalid field gets focus. `onSubmit` may return `{ errors, formError }` to show what the server said. A server message appears only on a field that has not changed since the submit; messages for fields that changed are dropped and counted in `form.droppedErrors`, with a message for the form. If `onSubmit` throws, `form.submitError` holds what it threw. `signal` aborts when the form unmounts or is reset.
- **Resetting.** `form.reset()` and `form.reset(values)` clear everything, and `form.resetField(path)` one field. New `initialValues` are ignored unless you pass `reinitialize: true`, which takes them in without overwriting fields that were edited.

Read [Forms hooks](../forms.md#forms) first: it holds what every hook in this group shares.

Every prop and return value: [api.md](../api.md).
