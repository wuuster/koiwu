<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useFormState

The form-wide state, for a component that shows it without rendering the form: a submit button, a list of problems, a status line. It returns `errors`, `submitting`, `submitCount`, `formError`, `droppedErrors` and `submitError`, and renders again when a message or the submit state changes, not when a value changes.

```tsx
import { useFormState, type Form } from '@koiwu/react-hooklink';

export function SubmitStatus({ form }: { form: Form<{ email: string }> }) {
  const { submitting, errors } = useFormState(form);
  const count = Object.keys(errors).length;

  return <p aria-live="polite">{submitting ? 'Sending…' : count > 0 ? `${count} problems to fix` : ''}</p>;
}
```

`form.fieldId(path)` gives the `id` of a field's input, for a label's `htmlFor` or a link to the field.

Read [Forms hooks](../forms.md#forms) first: it holds what every hook in this group shares.

Every prop and return value: [api.md](../api.md).
