<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# MessageList

## MessageList

A conversation: messages named by author, answers spoken in sentences, tool approvals and scrolling that follows new text.

```tsx
import { MessageList, type Message } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function Chat({ messages, busy }: { messages: Message[]; busy: boolean }) {
  return (
    <div style={{ height: 400, display: 'grid' }}>
      <MessageList messages={messages} status={busy ? 'streaming' : 'done'} />
    </div>
  );
}
```

- It holds no messages and talks to no server: pass them in.
- Give it a height, or it has nothing to scroll in.
- `onApprove` and `onDeny` get the tool call; run the tool only from `onApprove`.
- System messages are left out unless `showSystem` is set.
- With `status="error"` it shows “The answer failed”. After the person stops an answer, pass `doneMessage="Answer stopped"`.

It has no Stop button of its own, since your code owns the request. Put one beside it:

```tsx
import { useState } from 'react';
import { MessageList, useTextStream, type Message } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function Answer() {
  const [asked, setAsked] = useState(0);
  const { text, status, stopped, start, stop } = useTextStream();
  const ask = () => {
    setAsked((n) => n + 1);
    void start((signal) => fetch('/api/ask', { method: 'POST', signal }));
  };
  const messages: Message[] = asked ? [{ id: `answer-${asked}`, role: 'assistant', parts: [{ type: 'text', text }] }] : [];

  return (
    <>
      <div style={{ height: 400, display: 'grid' }}>
        <MessageList messages={messages} status={status} doneMessage={stopped ? 'Answer stopped' : undefined} />
      </div>
      <button type="button" onClick={status === 'streaming' ? stop : ask}>
        {status === 'streaming' ? 'Stop' : 'Ask'}
      </button>
    </>
  );
}
```

Every prop and return value: [api.md](api.md).
