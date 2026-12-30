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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function MessageList({ messages, status, announce, doneMessage, onApprove, onDeny, describe, renderText, showSystem, labels, className }: MessageListProps): react.JSX.Element

interface MessageListProps {
    messages: readonly Message[];
    /** The state of the last assistant message. */
    status?: StreamStatus;
    announce?: 'sentence' | 'end' | 'off';
    /** Said after an answer, such as "Answer stopped" once the person has stopped it. */
    doneMessage?: string;
    onApprove?: (call: MessageToolCall) => void;
    onDeny?: (call: MessageToolCall, reason?: string) => void;
    describe?: (call: MessageToolCall) => string;
    /** Draws a message's text your way, such as from Markdown. */
    renderText?: (text: string, message: Message) => ReactNode;
    /** System messages are instructions to the model and are left out unless asked for. */
    showSystem?: boolean;
    /** Any of the words, including only some of the roles. */
    labels?: Partial<Omit<MessageListLabels, 'roles'>> & {
        roles?: Partial<MessageListLabels['roles']>;
    };
    className?: string;
}

interface Message {
    id: string;
    role: 'user' | 'assistant' | 'system';
    parts: MessagePart[];
}

type StreamStatus = 'idle' | 'streaming' | 'done' | 'error'

interface MessageToolCall extends ToolCallData {
    id: string;
    /** What to approve or deny by, when the client gives approvals their own id. */
    approvalId?: string;
}

interface MessageListLabels {
    list: string;
    latest: string;
    error: string;
    roles: Record<Message['role'], string>;
}
```
