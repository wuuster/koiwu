import { useState } from 'react';
import { useDataGroups, useDataSource } from '@koiwu/react-hooklink-data/react';
import { askModel } from './model';

export function AskPayments({ file }: { file: File }) {
  const data = useDataSource([file], { columns: { amount: { type: 'decimal', scale: 4 } } });
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState(false);
  const groups = useDataGroups(data, { groupBy: 'city', measures: [{ column: 'amount', fn: 'sum' }] }).groups ?? [];

  async function ask() {
    for await (const event of askModel({ prompt: question, tools: [{ name: 'query', description: 'Query the file', inputSchema: {} }] })) {
      if (event.type === 'tool-call') setAsked(true);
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
      {asked && (
        <>
          <ul>
            {groups.map((g) => (
              <li key={g.key}>
                {g.key}: {g.values[0]}
              </li>
            ))}
          </ul>
        </>
      )}
    </form>
  );
}
