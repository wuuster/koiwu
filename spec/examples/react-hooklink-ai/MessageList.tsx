import { MessageList, type Message } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css'; // once, at the app's root

const messages: Message[] = [
  { id: '1', role: 'user', parts: [{ type: 'text', text: 'Delete the draft invoice.' }] },
  {
    id: '2',
    role: 'assistant',
    parts: [{ type: 'tool', call: { id: 'a', name: 'delete_invoice', input: { id: 'INV-7' }, state: 'awaiting-approval' } }],
  },
];

export default function Chat({ approve = () => {} }: { approve?: (callId: string) => void }) {
  return <MessageList messages={messages} onApprove={(call) => approve(call.id)} onDeny={() => {}} />;
}
