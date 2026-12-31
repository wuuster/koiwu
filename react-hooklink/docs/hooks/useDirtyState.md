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

Every prop and return value: [api.md](../api.md).
