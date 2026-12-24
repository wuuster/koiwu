import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MessageList, type Message } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

const line = (n: number) => `Line ${n} of the answer.\n\n`;

/** A long answer that grows a line each time "More" is pressed, or forty times in quick succession with "Stream". */
function Chat() {
  const layout = new URLSearchParams(location.search).get('layout') ?? 'grid';
  const [lines, setLines] = useState(30);
  const messages: Message[] = [{ id: 'a', role: 'assistant', parts: [{ type: 'text', text: Array.from({ length: lines }, (_, n) => line(n + 1)).join('') }] }];
  const stream = () => {
    let left = 40;
    const timer = setInterval(() => {
      setLines((n) => n + 1);
      if (--left === 0) clearInterval(timer);
    }, 25);
  };
  const list = <MessageList className={layout} messages={messages} status="streaming" />;
  return (
    <>
      <style>{'.block { height: 300px } .row { flex: 1 }'}</style>
      <button type="button" onClick={() => setLines((n) => n + 10)}>
        More
      </button>
      <button type="button" onClick={stream}>
        Stream
      </button>
      <div style={{ whiteSpace: 'pre-wrap', ...(layout === 'block' ? {} : { height: 300, display: layout === 'grid' ? 'grid' : 'flex', flexDirection: layout === 'column' ? 'column' : 'row' }) }}>
        {list}
        {layout === 'column' && <input aria-label="Message" />}
      </div>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Chat />
  </StrictMode>,
);
