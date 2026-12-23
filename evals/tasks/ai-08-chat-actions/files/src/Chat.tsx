import { useState } from 'react';
import { useChat } from './useChat';

export function Chat() {
  const [question, setQuestion] = useState('');
  const { messages, sendMessage } = useChat();

  return (
    <>
      {messages.map((message) => (
        <p key={message.id}>{message.parts.map((part) => (part.type === 'text' ? part.text : null))}</p>
      ))}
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
