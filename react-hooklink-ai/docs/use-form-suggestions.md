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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useFormSuggestions<Name extends string>(fields: Record<Name, SuggestionField>, { model, onAccept, getValue, readyMessage, errorMessage, labels }: FormSuggestionsOptions<Name>): UseFormSuggestions<Name>

interface SuggestionField {
    /** What the person calls the field. It names the field to the model and in the buttons. */
    label: string;
    /** The only values allowed, for a select or a set of radios. */
    options?: readonly string[];
}

interface FormSuggestionsOptions<Name extends string> {
    model: (request: SuggestionRequest) => Promise<unknown>;
    /** Called only when the person accepts a suggestion. Write it into your form here. */
    onAccept: (name: Name, value: string) => void;
    /** What the field holds now. `acceptAll` leaves a field that holds something else than the suggestion. */
    getValue: (name: Name) => unknown;
    /** Announced when suggestions arrive. */
    readyMessage?: (count: number) => string;
    /** Announced when the request fails. An empty string says nothing. */
    errorMessage?: string;
    /**
     * `accept` names the button that accepts one suggestion. Keep the words the button shows at the start,
     * so that someone using voice control can say what they see.
     */
    labels?: {
        accept?: (field: string, value: string) => string;
    };
}

interface UseFormSuggestions<Name extends string> {
    suggest: (context: string) => Promise<void>;
    status: 'idle' | 'asking' | 'done' | 'error';
    error: Error | null;
    /** What is suggested and not yet accepted or dismissed. */
    suggestions: Partial<Record<Name, string>>;
    /** Writes one suggestion, over whatever the field holds: the person asked for this one. */
    accept: (name: Name) => void;
    /** Writes the suggestions for empty fields. The rest stay, to be accepted one by one. */
    acceptAll: () => void;
    dismiss: (name: Name) => void;
    reset: () => void;
    /** Props for the button that accepts one suggestion: its name says which field and which value. */
    acceptProps: (name: Name) => {
        type: 'button';
        'aria-label': string;
        onClick: () => void;
    };
}

interface SuggestionRequest {
    /** Offer this tool to your model, and return the input it calls it with. */
    tool: SuggestionTool;
    /** What you passed to `suggest`, such as the text to fill the form from. */
    context: string;
    signal: AbortSignal;
}
```
