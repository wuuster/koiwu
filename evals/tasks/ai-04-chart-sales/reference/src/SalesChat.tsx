import { useState } from 'react';
import { useDataGroups, useDataSource } from '@koiwu/react-hooklink-data/react';
import { askModel } from './model';

export function SalesChat({ file }: { file: File }) {
  const data = useDataSource([file], { columns: { amount: { type: 'decimal', scale: 4 } } });
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState(false);
  const groups = useDataGroups(data, { groupBy: 'region', measures: [{ column: 'amount', fn: 'sum' }] }).groups ?? [];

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
        <svg role="img" aria-label="Totals" viewBox="0 0 100 40">
          {groups.map((g, i) => (
            <rect key={g.key} x={i * 20} y={0} width={15} height={30} />
          ))}
        </svg>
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
