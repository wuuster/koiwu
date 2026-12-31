<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useFormSuggestions

## useFormSuggestions

Suggestions for a form’s fields from your model, written into the form only when the person accepts them.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { useFormSuggestions, type SuggestionRequest } from '@koiwu/react-hooklink-ai';

/** Your model call: offer `tool`, and return the input the model calls it with. */
declare function callMyModel(request: SuggestionRequest): Promise<unknown>;

export function Address({ letter }: { letter: string }) {
  const form = useForm({ initialValues: { city: '' } });
  const help = useFormSuggestions(
    { city: { label: 'City' } },
    {
      model: callMyModel,
      onAccept: (name, value) => form.setValue(name, value),
      getValue: (name) => form.getValue(name),
    },
  );

  return (
    <form {...form.formProps}>
      <label>
        City <input {...form.field('city')} />
      </label>
      {help.suggestions.city && <button {...help.acceptProps('city')}>Use {help.suggestions.city}</button>}
      <button type="button" onClick={() => help.suggest(letter)}>
        Suggest
      </button>
    </form>
  );
}
```

- Nothing is written into the form until `accept`, `acceptAll` or the button from `acceptProps`.
- `acceptAll` leaves a filled field alone, so what the person typed stays. Its suggestion stays on offer, and accepting that one replaces the field.
- Suggestions for fields you did not name, empty ones and values outside `options` are dropped.
- The number ready is announced, and so is a failed request; no focus moves.
- The button from `acceptProps` is named “Use Boston for City”. If it shows other words, pass `labels.accept` so that its name starts with them.

Every prop and return value: [api.md](api.md).
