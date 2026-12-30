<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useAutoSave

Saves a value a moment after it stops changing (`delay`, 1,000 ms by default). Saves never overlap: a change during a save is sent once, after it, with the latest value. A failed save is not retried: the value that failed is sent again only when it changes (the next change tries again) or when you call `flush()`, never by turning `enabled` off and on, a new `delay` or a render. Turning `enabled` off stops everything, a save that was waiting behind the one in flight included, and the save on unmount. Only an explicit `flush()` still saves while it is off: you asked for it. It does not save on the first render. When the component unmounts, a save in flight is aborted and nothing more is sent, unless you ask for `saveOnUnmount: true`, whose last save is never aborted (which does not send a value again that already failed, and reads the option as it is when the component goes: turning it off earlier saves nothing).

```tsx
import { useState } from 'react';
import { useAutoSave } from '@koiwu/react-hooklink';

export function Draft() {
  const [text, setText] = useState('');
  const { status, flush } = useAutoSave(text, async (value, signal) => {
    await fetch('/api/draft', { method: 'PUT', body: value, signal });
  });

  return (
    <>
      <textarea aria-label="Draft" value={text} onChange={(event) => setText(event.target.value)} />
      <p aria-live="polite">{status === 'saving' ? 'Saving…' : status === 'error' ? 'Not saved' : status === 'saved' ? 'Saved' : ''}</p>
      <button onClick={() => void flush()}>Save now</button>
    </>
  );
}
```

`status` is `'idle'`, `'waiting'`, `'saving'`, `'saved'` or `'error'`. It also returns `error` and `savedAt`.

Read [Forms hooks](../forms.md#forms) first: it holds what every hook in this group shares.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useAutoSave<T>(value: T, save: (value: T, signal: AbortSignal) => void | Promise<void>, options?: AutoSaveOptions<T>): AutoSave

interface AutoSaveOptions<T> {
    /** Milliseconds to wait after the last change. Default 1000. */
    delay?: number;
    /** Turn saving off. Default `true`. */
    enabled?: boolean;
    /** Save unsaved changes when the component unmounts. Off by default. That save is never aborted. */
    saveOnUnmount?: boolean;
    /** What counts as already saved. Default: the first value this hook sees. */
    initialValue?: T;
    isEqual?: (a: T, b: T) => boolean;
}

interface AutoSave {
    /** `waiting` has changes not yet sent, `saving` is in flight, `error` means the last save threw. */
    status: 'idle' | 'waiting' | 'saving' | 'saved' | 'error';
    /** What the last save threw. */
    error: unknown;
    /** When the last save finished, as a timestamp. */
    savedAt: number | undefined;
    /** Saves any changes now, after the save in flight, and resolves when that is done. */
    flush: () => Promise<void>;
}
```
