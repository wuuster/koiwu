import { useState } from 'react';
import { useStickToBottom } from '@koiwu/react-hooklink-ai';
import { askModel } from './model';

export function Chat() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const { ref } = useStickToBottom();

  async function ask() {
    setAnswer('');
    for await (const event of askModel({ prompt: question })) {
      if (event.type === 'text') setAnswer((text) => text + event.text);
    }
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void ask();
      }}
    >
      <label>
        Question <input value={question} onChange={(event) => setQuestion(event.target.value)} />
      </label>
      <button type="submit">Ask</button>
      <div ref={ref} style={{ height: 120, overflowY: 'auto' }}>
        <p>{answer}</p>
      </div>
    </form>
  );
}
