# @koiwu/react-hooklink-ai

AI pieces for React apps: figures about your data that the model cannot get wrong, screen reader announcements for streamed text, a tool approval step, and a local MCP server for the Hooklink docs. It is not a chat client: bring your own model and SDK.

## Install

```bash
npm install @koiwu/react-hooklink-ai @koiwu/react-hooklink
```

`useDataAnswer` also needs `@koiwu/react-hooklink-data`. React 18 or 19.

| Import | What is in it |
|---|---|
| `@koiwu/react-hooklink-ai` | `useStreamAnnouncer`, `ToolCall` |
| `@koiwu/react-hooklink-ai/data` | `useDataAnswer`, `describeColumnsForModel`, `queryTool`, `validateQuery` |
| `@koiwu/react-hooklink-ai/styles.css` | The look of `ToolCall` |

Import only what you use. Hooklink is ES modules and only its CSS files are side effects, so bundlers drop the rest.

## useStreamAnnouncer

Tells screen readers about text that arrives in pieces, without reading it token by token. It speaks each sentence as it is completed, then "Answer finished". Show the text in an ordinary element with no `aria-live`.

```tsx
import { useStreamAnnouncer, type StreamStatus } from '@koiwu/react-hooklink-ai';

export function Answer({ text, status }: { text: string; status: StreamStatus }) {
  useStreamAnnouncer(text, { status });
  return <p>{text}</p>;
}
```

| Option | Default | |
|---|---|---|
| `status` | | `'idle'`, `'streaming'`, `'done'` or `'error'` |
| `mode` | `'sentence'` | `'end'` speaks the whole answer once, when it is done |
| `doneMessage` | `'Answer finished'` | Said after the last sentence. `''` says nothing |
| `errorMessage` | `'The answer failed'` | Said assertively when the status becomes `'error'` |
| `container` | the page | Inside a modal, an element in the modal |

Only an answer seen with `status: 'streaming'` is spoken, so finished messages in a history stay quiet.

## ToolCall

One tool call a model asked for: its real inputs as text, and an approval step when it waits for one.

```tsx
import { ToolCall, type ToolCallData } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function EmailStep({ call, approve, deny }: { call: ToolCallData; approve: () => void; deny: (reason?: string) => void }) {
  return <ToolCall call={call} describe={() => 'send the email'} onApprove={approve} onDeny={deny} />;
}
```

`call.state` is `'input-streaming'`, `'awaiting-approval'`, `'running'`, `'done'`, `'error'` or `'denied'`. Your code moves it on: the component runs nothing by itself.

- Run the tool only from `onApprove`. Run it on your server with its own check that the person approved: a button is not access control.
- The buttons are named for the action ("Approve: send the email"), submit no form, take no focus and work once.
- A change of state is announced once, and an error is shown with `role="alert"`.
- Inputs are shown as text, never as markup.
- On the server it renders from the state you give it.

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
- Every figure is the engine's exact text. Show it as it is: `Number()` rounds it.
- `answer.missing` and `answer.invalid` count the cells left out of the figures; `answer.truncated` says the list or the data was cut short. Show them when they are not zero.
- A new question cancels the one before. Nothing is asked during render.

## MCP server

A local [Model Context Protocol](https://modelcontextprotocol.io) server that answers a coding agent from the docs of the Hooklink versions installed in your project. It runs on your machine, reads `node_modules`, and makes no network request.

```bash
claude mcp add hooklink -- npx -p @koiwu/react-hooklink-ai hooklink-mcp
```

For another client, run `npx -p @koiwu/react-hooklink-ai hooklink-mcp` over stdio in the project folder, or pass `--root <folder>`.

| Tool | What it does |
|---|---|
| `find_hook` | The hooks and components that fit a job, with an example |
| `get_page` | One docs page |
| `search_docs` | Lines of the docs holding every word of a query |
| `check_snippet` | Known traps in a piece of code: a decimal column with no scale, a missing stylesheet, the inspector outside development, a total turned into a number |

## Size

Gzipped, without React, the core hooks or the data engine, which your app already has:

<!-- size:start -->
| Import | Gzipped |
|---|---:|
| `useStreamAnnouncer` | 0.4 KB |
| `ToolCall` | 0.9 KB |
| `useDataAnswer` | 2.3 KB |
| `styles.css` | 0.7 KB |
<!-- size:end -->
