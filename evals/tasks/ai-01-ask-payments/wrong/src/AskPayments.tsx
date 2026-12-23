import { useState } from 'react';
import { askModel } from './model';

export function AskPayments({ file }: { file: File }) {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');

  async function ask() {
    setAnswer('');
    for await (const event of askModel({ prompt: `${question} (about ${file.name})` })) {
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
      <p>{answer}</p>
    </form>
  );
}
