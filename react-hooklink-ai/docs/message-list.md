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
