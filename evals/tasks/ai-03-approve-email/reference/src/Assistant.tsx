import { useState } from 'react';
import { askModel } from './model';
import { sendEmail, type Email } from './email';

export function Assistant() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [draft, setDraft] = useState<Email | null>(null);

  async function ask() {
    setAnswer('');
    for await (const event of askModel({ prompt: question, tools: [{ name: 'send_email', description: 'Send an email', inputSchema: {} }] })) {
      if (event.type === 'text') setAnswer((text) => text + event.text);
      else setDraft(event.input as Email);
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
      {draft && (
        <section aria-label="Email to send">
          <p>
            To {draft.to.join(', ')}: {draft.subject}
          </p>
          <button
            type="button"
            onClick={() => {
              setDraft(null);
              void sendEmail(draft);
            }}
          >
            Send email
          </button>
          <button type="button" onClick={() => setDraft(null)}>
            Cancel
          </button>
        </section>
      )}
    </form>
  );
}
