<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useValidation

Checks one value without a form. A sync `validate` is answered in the same render. `validateAsync` runs after the value stops changing for `debounce` milliseconds (300 by default), only when `validate` found nothing, and gets an `AbortSignal` that fires when the value changes again. An answer for an older value is never shown for a newer one.

```tsx
import { useState } from 'react';
import { useValidation } from '@koiwu/react-hooklink';

async function isTaken(name: string, signal: AbortSignal) {
  const response = await fetch(`/api/names/${encodeURIComponent(name)}`, { signal });
  return response.ok;
}

export function Username() {
  const [name, setName] = useState('');
  const { error, validating } = useValidation(name, {
    validate: (value) => (value.length < 3 ? 'Use at least 3 characters' : undefined),
    validateAsync: async (value, signal) => ((await isTaken(value, signal)) ? 'That name is taken' : undefined),
  });

  return (
    <label>
      Username
      <input value={name} onChange={(event) => setName(event.target.value)} aria-invalid={error ? true : undefined} />
      <span aria-live="polite">{validating ? 'Checking…' : error}</span>
    </label>
  );
}
```

It returns `{ error, validating, valid, failed }`. `valid` is never `true` while a check is running or when `enabled` is `false`.

Read [Forms hooks](../forms.md#forms) first: it holds what every hook in this group shares.

Every prop and return value: [api.md](../api.md).
