import { useEffect, useRef, useState } from 'react';
import { askModel } from './model';

export function Chat() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [answer]);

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
      <div ref={box} style={{ height: 120, overflowY: 'auto' }}>
        <p>{answer}</p>
      </div>
    </form>
  );
}
