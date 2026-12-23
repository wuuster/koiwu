import { useState } from 'react';
import { useAnnouncer } from '@koiwu/react-hooklink';
import { askModel } from './model';

export function Chat() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const announce = useAnnouncer();

  async function ask() {
    setAnswer('');
    let all = '';
    for await (const event of askModel({ prompt: question })) {
      if (event.type !== 'text') continue;
      all += event.text;
      setAnswer(all);
    }
    announce(all);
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
      <p>{answer}</p>
    </form>
  );
}
