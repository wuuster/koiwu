<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useDataAnswer

## useDataAnswer

Answers a question about a file with figures the data engine computes. The model is given the column names and types and writes a query. It never sees a row, and it never adds up a number.

```tsx
import { useState } from 'react';
import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { useDataAnswer, type DataAnswerRequest } from '@koiwu/react-hooklink-ai/data';

/** Your model call: offer `tool`, and return the input the model calls it with. */
declare function callMyModel(request: DataAnswerRequest): Promise<unknown>;

export function AskPayments({ file }: { file: File }) {
  const data = useDataSource([file], { columns: { amount: { type: 'decimal', scale: 2 } } });
  const { ask, status, query, answer, error } = useDataAnswer(data, { model: callMyModel });
  const [question, setQuestion] = useState('');

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void ask(question);
      }}
    >
      <label>
        Question <input value={question} onChange={(event) => setQuestion(event.target.value)} />
      </label>
      <button type="submit" disabled={data.snapshot.status !== 'ready' || status === 'asking'}>
        Ask
      </button>
      {query && <p>Computed: {JSON.stringify(query)}</p>}
      {answer && (
        <ul>
          {answer.rows.map((row) => (
            <li key={row.key ?? ''}>
              {row.key}: {row.sum ?? row.count}
            </li>
          ))}
        </ul>
      )}
      {error && <p role="alert">{error.message}</p>}
    </form>
  );
}
```

- Declare decimal columns with their scale. Without it the type is guessed, and values with more places are left out of sums.
- A query is one set of filters, at most one `groupBy`, and `sum`, `mean`, `min` or `max` of one column each. With none of them it counts rows.
- Anything else the model sends is refused and `error` says why. A query only reads.
- Every figure is the engine's text. Show it as it is: `Number()` rounds it.
- Counts, and sums of `integer` and `decimal` columns, are exact, and a mean is rounded. A `number` column is floating point, where 0.1 + 0.2 gives 0.30000000000000004: declare money as `decimal`.
- `answer.missing` and `answer.invalid` count the cells left out of the figures; `answer.truncated` says the list or the data was cut short. Show them when they are not zero.
- A new question cancels the one before. Nothing is asked during render.

Every prop and return value: [api.md](api.md).
