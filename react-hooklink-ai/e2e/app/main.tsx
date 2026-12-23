import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MessageList, type Message } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

const line = (n: number) => `Line ${n} of the answer.\n\n`;

/** A long answer that grows a line each time the button is pressed, as a stream would. */
function Chat() {
  const [lines, setLines] = useState(30);
  const messages: Message[] = [{ id: 'a', role: 'assistant', parts: [{ type: 'text', text: Array.from({ length: lines }, (_, n) => line(n + 1)).join('') }] }];
  return (
    <>
      <button type="button" onClick={() => setLines((n) => n + 10)}>
        More
      </button>
      <div style={{ height: 300, display: 'grid', whiteSpace: 'pre-wrap' }}>
        <MessageList messages={messages} status="streaming" />
      </div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Chat />
  </StrictMode>,
);
