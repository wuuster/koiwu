<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# ToolCall

## ToolCall

One tool call a model asked for: its real inputs as text, and an approval step when it waits for one.

```tsx
import { ToolCall, type ToolCallData } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function EmailStep({ call, approve, deny }: { call: ToolCallData; approve: () => void; deny: (reason?: string) => void }) {
  return <ToolCall call={call} describe={() => 'send the email'} onApprove={approve} onDeny={deny} />;
}
```

`call.state` is `'input-streaming'`, `'awaiting-approval'`, `'running'`, `'done'`, `'error'` or `'denied'`. Your code moves it on: the component runs nothing by itself.

- Give each call its own `id`. It is how one call is told from the next when their names and inputs match, and how a call already answered is not asked about again.
- Run the tool only from `onApprove`. Run it on your server with its own check that the person approved: a button is not access control.
- The buttons are named for the action ("Approve: send the email"), submit no form, take no focus and work once.
- A change of state is announced once, and an error is shown with `role="alert"`.
- Inputs are shown as text, never as markup.
- On the server it renders from the state you give it.

Every prop and return value: [api.md](api.md).
