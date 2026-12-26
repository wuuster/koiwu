import { ToolCall } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css'; // once, at the app's root

export default function Approval({ run = () => {}, refuse = () => {} }: { run?: () => void; refuse?: () => void }) {
  return (
    <ToolCall
      call={{ name: 'send_email', input: { to: 'ada@example.com' }, state: 'awaiting-approval' }}
      describe={(call) => `Send an email: ${JSON.stringify(call.input)}`}
      // The server checks the approval again before running the tool.
      onApprove={run}
      onDeny={refuse}
    />
  );
}
