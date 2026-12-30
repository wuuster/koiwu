<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useEventCallback

A function that keeps the same identity but always sees the latest values. Call it from event handlers and effects, not during render.

```tsx
import { memo, useState } from 'react';
import { useEventCallback } from '@koiwu/react-hooklink';

const SendButton = memo(function SendButton({ onSend }: { onSend: () => void }) {
  return <button onClick={onSend}>Send</button>;
});

export function Chat() {
  const [text, setText] = useState('');
  // The same function on every render, so SendButton does not re-render as you type.
  const send = useEventCallback(() => alert(text));

  return (
    <>
      <input value={text} onChange={(e) => setText(e.target.value)} />
      <SendButton onSend={send} />
    </>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useEventCallback<Args extends unknown[], Result>(callback: (...args: Args) => Result): (...args: Args) => Result
```
