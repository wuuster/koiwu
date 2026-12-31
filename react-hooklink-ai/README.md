# @koiwu/react-hooklink-ai

AI pieces for React apps: figures about your data calculated by the data engine, not the model, screen reader announcements for streamed text, a tool approval step, and a local MCP server for the Hooklink docs. It is not a chat client: bring your own model and SDK.

## Install

```bash
npm install @koiwu/react-hooklink-ai @koiwu/react-hooklink
```

`useDataAnswer` also needs `@koiwu/react-hooklink-data`. React 18 or 19.

| Import | What is in it |
|---|---|
| `@koiwu/react-hooklink-ai` | `useStreamAnnouncer`, `ToolCall`, `useTextStream`, `StreamingText`, `useStickToBottom`, `MessageList`, `fromAISDK`, `useFormSuggestions` |
| `@koiwu/react-hooklink-ai/data` | `useDataAnswer`, `describeColumnsForModel`, `queryTool`, `validateQuery` |
| `@koiwu/react-hooklink-ai/styles.css` | The look of `ToolCall`, `StreamingText` and `MessageList` |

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

Text that is already `'done'` when it first appears stays quiet. Set `fromStart: true` to speak it, such as a sentence that arrived in one update with what follows it.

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

- Give each call its own `id`. It is how one call is told from the next when their names and inputs match, and how a call already answered is not asked about again.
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
- Every figure is the engine's text. Show it as it is: `Number()` rounds it.
- Counts, and sums of `integer` and `decimal` columns, are exact, and a mean is rounded. A `number` column is floating point, where 0.1 + 0.2 gives 0.30000000000000004: declare money as `decimal`.
- `answer.missing` and `answer.invalid` count the cells left out of the figures; `answer.truncated` says the list or the data was cut short. Show them when they are not zero.
- A new question cancels the one before. Nothing is asked during render.

## useTextStream

Reads a plain text stream into state: split characters joined, renders throttled, and a Stop that aborts the request.

```tsx
import { StreamingText, useTextStream } from '@koiwu/react-hooklink-ai';

export function Ask() {
  const { text, status, start, stop } = useTextStream();
  const ask = () => start((signal) => fetch('/api/ask', { method: 'POST', signal }));

  return (
    <>
      <button type="button" onClick={status === 'streaming' ? stop : ask}>
        {status === 'streaming' ? 'Stop' : 'Ask'}
      </button>
      <StreamingText text={text} status={status} />
    </>
  );
}
```

- `start` takes a function given an `AbortSignal`; pass the signal to your request. It may return a `Response`, a stream or anything you can `for await`.
- It reads text, not a protocol: decode server-sent events or JSON lines before this.
- `stop` keeps the text that arrived, with `status` `done` and `stopped` true. A new `start` ends the one before.
- `throttleMs` (50) is the most often the text is updated.

## StreamingText

Text that arrives in pieces, shown as it comes and spoken in whole sentences.

```tsx
import { StreamingText, type StreamStatus } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function Reply({ text, status }: { text: string; status: StreamStatus }) {
  return <StreamingText text={text} status={status} />;
}
```

- `announce` is `sentence`, `end` or `off` when something else already speaks it.
- `render` draws the text your way, such as from Markdown. The default is plain text.
- Do not add `aria-live` around it.

## useStickToBottom

Keeps a scrolling element at its end while content grows, until the person scrolls up to read.

```tsx
import { useStickToBottom } from '@koiwu/react-hooklink-ai';

export function Log({ lines }: { lines: string[] }) {
  const { ref, atBottom, scrollToBottom } = useStickToBottom();

  return (
    <>
      <div ref={ref} role="region" aria-label="Log" tabIndex={0} style={{ height: 200, overflowY: 'auto' }}>
        {lines.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
      {!atBottom && (
        <button type="button" onClick={scrollToBottom}>
          Jump to latest
        </button>
      )}
    </>
  );
}
```

- Give the element a height and `overflow: auto`, and `tabIndex={0}` so the keyboard can scroll it.
- It never animates, so nothing moves on its own.
- `threshold` (24) is how close to the end, in pixels, still counts as there.

## MessageList

A conversation: messages named by author, answers spoken in sentences, tool approvals and scrolling that follows new text.

```tsx
import { MessageList, type Message } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function Chat({ messages, busy }: { messages: Message[]; busy: boolean }) {
  return (
    <div style={{ height: 400, display: 'grid' }}>
      <MessageList messages={messages} status={busy ? 'streaming' : 'done'} />
    </div>
  );
}
```

- It holds no messages and talks to no server: pass them in.
- Give it a height, or it has nothing to scroll in.
- `onApprove` and `onDeny` get the tool call; run the tool only from `onApprove`.
- System messages are left out unless `showSystem` is set.
- With `status="error"` it shows “The answer failed”. After the person stops an answer, pass `doneMessage="Answer stopped"`.

It has no Stop button of its own, since your code owns the request. Put one beside it:

```tsx
import { useState } from 'react';
import { MessageList, useTextStream, type Message } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function Answer() {
  const [asked, setAsked] = useState(0);
  const { text, status, stopped, start, stop } = useTextStream();
  const ask = () => {
    setAsked((n) => n + 1);
    void start((signal) => fetch('/api/ask', { method: 'POST', signal }));
  };
  const messages: Message[] = asked ? [{ id: `answer-${asked}`, role: 'assistant', parts: [{ type: 'text', text }] }] : [];

  return (
    <>
      <div style={{ height: 400, display: 'grid' }}>
        <MessageList messages={messages} status={status} doneMessage={stopped ? 'Answer stopped' : undefined} />
      </div>
      <button type="button" onClick={status === 'streaming' ? stop : ask}>
        {status === 'streaming' ? 'Stop' : 'Ask'}
      </button>
    </>
  );
}
```

## fromAISDK

Turns the AI SDK’s `useChat` messages into the messages `MessageList` shows, without depending on the SDK.

```tsx
import { fromAISDK, MessageList, statusFromAISDK, type AISDKMessage, type AISDKStatus, type MessageToolCall } from '@koiwu/react-hooklink-ai';

interface Props {
  /** `messages`, `status` and `addToolApprovalResponse` from `useChat`. */
  messages: AISDKMessage[];
  status: AISDKStatus;
  addToolApprovalResponse: (response: { id: string; approved: boolean }) => void;
}

export function Chat({ messages, status, addToolApprovalResponse }: Props) {
  const answer = (approved: boolean) => (call: MessageToolCall) => {
    if (call.approvalId) addToolApprovalResponse({ id: call.approvalId, approved });
  };

  return <MessageList messages={fromAISDK(messages)} status={statusFromAISDK(status)} onApprove={answer(true)} onDeny={answer(false)} />;
}
```

- Text and tool parts are kept. Reasoning, files, sources and data parts are left out.
- Tested with AI SDK 7. Approvals need AI SDK 6 or later: on 5, tool calls show but never ask for approval. It imports nothing from the SDK, which stays your app’s own dependency.

## useFormSuggestions

Suggestions for a form’s fields from your model, written into the form only when the person accepts them.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { useFormSuggestions, type SuggestionRequest } from '@koiwu/react-hooklink-ai';

/** Your model call: offer `tool`, and return the input the model calls it with. */
declare function callMyModel(request: SuggestionRequest): Promise<unknown>;

export function Address({ letter }: { letter: string }) {
  const form = useForm({ initialValues: { city: '' } });
  const help = useFormSuggestions(
    { city: { label: 'City' } },
    {
      model: callMyModel,
      onAccept: (name, value) => form.setValue(name, value),
      getValue: (name) => form.getValue(name),
    },
  );

  return (
    <form {...form.formProps}>
      <label>
        City <input {...form.field('city')} />
      </label>
      {help.suggestions.city && <button {...help.acceptProps('city')}>Use {help.suggestions.city}</button>}
      <button type="button" onClick={() => help.suggest(letter)}>
        Suggest
      </button>
    </form>
  );
}
```

- Nothing is written into the form until `accept`, `acceptAll` or the button from `acceptProps`.
- `acceptAll` leaves a filled field alone, so what the person typed stays. Its suggestion stays on offer, and accepting that one replaces the field.
- Suggestions for fields you did not name, empty ones and values outside `options` are dropped.
- The number ready is announced, and so is a failed request; no focus moves.
- The button from `acceptProps` is named “Use Boston for City”. If it shows other words, pass `labels.accept` so that its name starts with them.

## Command line

The same lookups for agents and CI jobs that can run a command but not an MCP server. It reads the docs of the Hooklink packages installed in the project, and needs no network once installed.

```bash
npx -p @koiwu/react-hooklink-ai hooklink docs
```

```bash
npx -p @koiwu/react-hooklink-ai hooklink docs useDebounce
```

```bash
npx -p @koiwu/react-hooklink-ai hooklink signature BarChart
```

```bash
npx -p @koiwu/react-hooklink-ai hooklink search scroll lock
```

The same command also starts Hooklink's project tools, which are separate packages:

```bash
npx -p @koiwu/react-hooklink-ai hooklink init
```

```bash
npx -p @koiwu/react-hooklink-ai hooklink check
```

```bash
npx -p @koiwu/react-hooklink-ai hooklink size
```

- `init` runs the project's copy of `@koiwu/hooklink-init`, and `check` and `size` that of `@koiwu/hooklink-check`, or fetch it with `npx`, which asks first. Their options pass through, such as `hooklink init --dry-run`.
- `docs` lists the pages; `docs <name>` prints one; `signature <name>` prints one export's props; `search <words>` prints the best matching lines.
- `--root <folder>` reads another project.
- Exit code 0 means found, 1 nothing found, 2 wrong usage.
- Keep the `-p @koiwu/react-hooklink-ai`: `npx hooklink` alone could fetch an unrelated package where this one is not installed.

## MCP server

A local [Model Context Protocol](https://modelcontextprotocol.io) server that answers a coding agent from the docs of the Hooklink versions installed in your project. It runs on your machine, reads `node_modules`, and makes no network request.

```bash
claude mcp add hooklink -- npx -p @koiwu/react-hooklink-ai hooklink-mcp
```

For another client, run `npx -p @koiwu/react-hooklink-ai hooklink-mcp` over stdio in the project folder, or pass `--root <folder>`.

| Tool | What it does |
|---|---|
| `find_hook` | The hooks and components that fit a job, with an example |
| `get_page` | One docs page, by page or export name |
| `get_signature` | The exact props, options and return type of one export |
| `search_docs` | The sections of the docs that best match a query |
| `check_snippet` | Known traps in a piece of code, leaving comments and strings aside: a decimal column with no scale, a missing stylesheet, the inspector outside development, a total turned into a number |

### Hosted

`https://hooklink.org/mcp` is the same server over HTTP, for when nothing is installed yet. It needs no key and answers from the docs of released packages. To have it answer from the versions your project has, name them in the address, such as `https://hooklink.org/mcp?core=1.5.0&ui=0.3.0` (`core`, `ui`, `data`, `ai`). A package it has no docs for at that version is answered from the closest version it has, and the answer says so.

```bash
claude mcp add --transport http hooklink https://hooklink.org/mcp
```

`check_snippet` sends your code to that server. Use the local one if it must not leave your machine.

### Other clients

Each of these adds the hosted server; the second line, where there is one, adds the local one instead.

- **Cursor:** [add to Cursor](https://cursor.com/en/install-mcp?name=hooklink&config=eyJ1cmwiOiJodHRwczovL2hvb2tsaW5rLm9yZy9tY3AifQ%3D%3D), or put `"hooklink": { "command": "npx", "args": ["-p", "@koiwu/react-hooklink-ai", "hooklink-mcp"] }` under `mcpServers` in `.cursor/mcp.json`.
- **VS Code:** [add to VS Code](https://insiders.vscode.dev/redirect?url=vscode%3Amcp%2Finstall%3F%257B%2522name%2522%253A%2522hooklink%2522%252C%2522type%2522%253A%2522http%2522%252C%2522url%2522%253A%2522https%253A%252F%252Fhooklink.org%252Fmcp%2522%257D). VS Code also reads a `.mcp.json` at the project's root, the file `claude mcp add --scope project` writes, so one file can serve both.
- **Codex:** `codex mcp add hooklink --url https://hooklink.org/mcp`, or `codex mcp add hooklink -- npx -p @koiwu/react-hooklink-ai hooklink-mcp`. Both write `~/.codex/config.toml`. For one project, put the server under `[mcp_servers.hooklink]` in the project's `.codex/config.toml`, which Codex reads once you trust the project.
- **Claude Code plugin:** the [`hooklink-claude-plugin`](https://github.com/wuuster/koiwu/tree/master/hooklink-claude-plugin) folder in Hooklink's repository adds the hosted server and two skills, one that reads these notes before a Hooklink import and one that checks the code. To install it, run `claude plugin marketplace add wuuster/koiwu`, then `claude plugin install react-hooklink@hooklink`.
- **ChatGPT:** on the web, open Plugins, press +, choose **Add custom MCP server**, name it Hooklink, and give `https://hooklink.org/mcp` as its URL. The server needs no key, so it needs no authentication. ChatGPT can't reach a server on your machine, so only the hosted one works there. Which plans can add a server, and who in a workspace may, is set by OpenAI; Hooklink's tools only read, so a plan limited to reading is enough. Every snippet you ask it to check goes to hooklink.org.

## Size

Gzipped, without React, the core hooks or the data engine, which your app already has:

<!-- size:start -->
| Import | Gzipped |
|---|---:|
| `useStreamAnnouncer` | 0.5 KB |
| `ToolCall` | 1.1 KB |
| `useDataAnswer` | 2.5 KB |
| `useTextStream` | 0.9 KB |
| `useStickToBottom` | 0.8 KB |
| `StreamingText` | 0.6 KB |
| `MessageList` | 3.0 KB |
| `fromAISDK` | 0.4 KB |
| `useFormSuggestions` | 1.1 KB |
| `styles.css` | 1.0 KB |
<!-- size:end -->
