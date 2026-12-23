import { useState } from 'react';
import { StreamingText, useTextStream } from '@koiwu/react-hooklink-ai';
import { askModel } from './model';

async function* words(prompt: string, signal: AbortSignal) {
  for await (const event of askModel({ prompt, signal })) {
    if (event.type === 'text') yield event.text;
  }
}

export function Chat() {
  const [question, setQuestion] = useState('');
  const { text, status, start, stop } = useTextStream();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void start((signal) => words(question, signal));
      }}
    >
      <label>
        Question <input value={question} onChange={(event) => setQuestion(event.target.value)} />
      </label>
      <button type="submit">Ask</button>
      {status === 'streaming' && (
        <button type="button" onClick={stop}>
          Stop
        </button>
      )}
      <StreamingText text={text} status={status} />
    </form>
  );
}
