import { useDataAnswer, type DataAnswerRequest } from '@koiwu/react-hooklink-ai/data';
import { useDataSource } from '@koiwu/react-hooklink-data/react';

// Call your model on your server. It sees the question and the column names, not the rows.
const model = async ({ tool, question, signal }: DataAnswerRequest): Promise<unknown> => {
  const response = await fetch('/api/query', { method: 'POST', body: JSON.stringify({ tool, question }), signal });
  return response.json();
};

export default function Ask({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files);
  const { ask, answer, query, error } = useDataAnswer(data, { model });
  return (
    <>
      <button type="button" onClick={() => void ask('Total amount by customer')}>
        Ask
      </button>
      {query && <p>Counted with: {JSON.stringify(query)}</p>}
      {answer?.rows.map((row) => (
        <p key={row.key}>
          {row.key}: {row.sum ?? row.count}
        </p>
      ))}
      {error && <p role="alert">{error.message}</p>}
    </>
  );
}
