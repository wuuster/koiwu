<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# fromAISDK

## fromAISDK

Turns the AI SDK’s `useChat` messages into the messages `MessageList` shows, without depending on the SDK.

```tsx
import { fromAISDK, MessageList, statusFromAISDK, type AISDKMessage, type AISDKStatus, type MessageToolCall } from '@koiwu/react-hooklink-ai';

interface Props {
  /** `messages`, `status` and `addToolApprovalResponse` from `useChat`. */
  messages: AISDKMessage[];
  status: AISDKStatus;
  addToolApprovalResponse: (response: { id: string; approved: boolean }) => void;
}

export function Chat({ messages, status, addToolApprovalResponse }: Props) {
  const answer = (approved: boolean) => (call: MessageToolCall) => {
    if (call.approvalId) addToolApprovalResponse({ id: call.approvalId, approved });
  };

  return <MessageList messages={fromAISDK(messages)} status={statusFromAISDK(status)} onApprove={answer(true)} onDeny={answer(false)} />;
}
```

- Text and tool parts are kept. Reasoning, files, sources and data parts are left out.
- Tested with AI SDK 7. Approvals need AI SDK 6 or later: on 5, tool calls show but never ask for approval. It imports nothing from the SDK, which stays your app’s own dependency.

Every prop and return value: [api.md](api.md).
