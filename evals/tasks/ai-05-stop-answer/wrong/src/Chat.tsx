import { useState } from 'react';
import { askModel } from './model';

export function Chat() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [hidden, setHidden] = useState(false);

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
      <button type="button" onClick={() => setHidden(true)}>
        Stop
      </button>
      {!hidden && <p>{answer}</p>}
    </form>
  );
}
