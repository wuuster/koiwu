import { useState } from 'react';
import { fromAISDK, MessageList, statusFromAISDK, type MessageToolCall } from '@koiwu/react-hooklink-ai';
import { useChat } from './useChat';

export function Chat() {
  const [question, setQuestion] = useState('');
  const { messages, status, sendMessage, addToolApprovalResponse } = useChat();
  const answer = (approved: boolean) => (call: MessageToolCall) => {
    if (call.approvalId) addToolApprovalResponse({ id: call.approvalId, approved });
  };

  return (
    <>
      <MessageList messages={fromAISDK(messages)} status={statusFromAISDK(status)} onApprove={answer(true)} onDeny={answer(false)} />
      <form
        onSubmit={(event) => {
          event.preventDefault();
          sendMessage({ text: question });
        }}
      >
        <label>
          Question <input value={question} onChange={(event) => setQuestion(event.target.value)} />
        </label>
        <button type="submit">Ask</button>
      </form>
    </>
  );
}
