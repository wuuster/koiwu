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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useValidation<T>(value: T, options?: ValidationOptions<T>): Validation

interface ValidationOptions<T> {
    /** Checked while rendering, so there is never a frame that shows an old answer. Return a message when the value is not acceptable. */
    validate?: (value: T) => string | undefined | void;
    /** Checked after `debounce` milliseconds without a change, and only when `validate` found nothing. Its `signal` is aborted when the value changes. */
    validateAsync?: (value: T, signal: AbortSignal) => Promise<string | undefined | void>;
    /** Milliseconds to wait after the last change before the async check. Default 300. */
    debounce?: number;
    /** Turn checking off, for example until a field has been touched. Default `true`. */
    enabled?: boolean;
    /** Shown when a check throws or rejects. A check that could not run never counts as passing. */
    failureMessage?: string;
}

interface Validation {
    /** The message for the current value, from whichever check found one. */
    error: string | undefined;
    /** An async check for the current value has not finished. */
    validating: boolean;
    /** Every check has finished and passed. Never true while checking, or while `enabled` is false. */
    valid: boolean;
    /** A check threw or rejected, so `error` is the failure message rather than a verdict. */
    failed: boolean;
}
```
