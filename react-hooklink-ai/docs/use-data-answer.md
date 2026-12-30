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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useDataAnswer(data: DataSource | {
    source: DataSource | null;
} | null | undefined, { model, maxGroups }: DataAnswerOptions): UseDataAnswer

interface DataAnswerOptions {
    /** Your model call. Return the tool's input, or `null` if the model did not call it. */
    model: (request: DataAnswerRequest) => Promise<unknown>;
    /** The most groups an answer lists. */
    maxGroups?: number;
}

interface UseDataAnswer {
    ask: (question: string) => Promise<void>;
    reset: () => void;
    status: 'idle' | 'asking' | 'done' | 'error';
    /** The checked query, to show the person what was computed. */
    query: DataQuery | null;
    answer: DataAnswer | null;
    error: Error | null;
}

interface DataAnswerRequest {
    /** Offer this tool to your model, and return the input it calls it with. */
    tool: DataQueryTool;
    question: string;
    signal: AbortSignal;
}

interface DataQuery {
    filter?: Array<{
        column: string;
        op: FilterOp;
        value?: string;
        value2?: string;
        values?: string[];
    }>;
    groupBy?: string;
    sum?: string;
    mean?: string;
    min?: string;
    max?: string;
}

interface DataAnswer {
    rows: DataAnswerRow[];
    /** Cells that are empty, or not valid for their column, among the rows matched: they are in no figure. */
    missing: number;
    invalid: number;
    /** True when there were more groups than are listed, or the data itself was cut short. */
    truncated: boolean;
    /** The data's revision these figures are of: it changes when the data is edited. */
    revision: number;
}
```
