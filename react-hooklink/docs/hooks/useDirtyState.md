<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useDirtyState

Whether a value has changed since it was saved. It compares by content for plain objects, lists and dates (or use `isEqual`). `warnOnLeave: true` asks the browser to confirm before the page is closed, only while there are unsaved changes.

Pass the value you actually sent to `markClean`. Anything typed while the save was running then stays dirty.

```tsx
import { useState } from 'react';
import { useDirtyState } from '@koiwu/react-hooklink';

export function Notes() {
  const [text, setText] = useState('');
  const { dirty, markClean } = useDirtyState(text, { warnOnLeave: true });

  async function save() {
    const sent = text;
    await fetch('/api/notes', { method: 'PUT', body: sent });
    markClean(sent);
  }

  return (
    <>
      <textarea aria-label="Notes" value={text} onChange={(event) => setText(event.target.value)} />
      <button onClick={() => void save()} disabled={!dirty}>
        Save
      </button>
    </>
  );
}
```

Call `markClean()` yourself rather than passing it straight to `onClick`, which would hand it the event.

Read [Forms hooks](../forms.md#forms) first: it holds what every hook in this group shares.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useDirtyState<T>(value: T, options?: DirtyStateOptions<T>): DirtyState<T>

interface DirtyStateOptions<T> {
    /** What counts as unchanged. Default: the first value this hook sees. */
    initialValue?: T;
    /** Ask the browser to confirm before the page is closed or reloaded while there are unsaved changes. Default `false`. */
    warnOnLeave?: boolean;
    /** How to compare two values. Default: by content for plain objects, lists and dates. */
    isEqual?: (a: T, b: T) => boolean;
}

interface DirtyState<T> {
    /** The value differs from the saved one. */
    dirty: boolean;
    /** The value that counts as saved. */
    baseline: T;
    /**
     * Counts a value as saved. Pass the value that was actually sent: edits made while the
     * save was running then stay dirty. Without one, the current value counts as saved.
     * Call it as `markClean()`; do not pass it straight to `onClick`, which would hand it the event.
     */
    markClean: (savedValue?: T) => void;
}
```
