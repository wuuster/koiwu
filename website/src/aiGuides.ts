import type { Guide } from './guides';

export type AiGuideName = 'use-data-answer' | 'use-stream-announcer' | 'tool-call' | 'use-text-stream' | 'streaming-text' | 'use-stick-to-bottom' | 'message-list' | 'from-ai-sdk' | 'use-form-suggestions' | 'mcp-server' | 'hosted-mcp' | 'command-line';
export const aiGuideNames: AiGuideName[] = ['use-data-answer', 'use-stream-announcer', 'tool-call', 'use-text-stream', 'streaming-text', 'use-stick-to-bottom', 'message-list', 'from-ai-sdk', 'use-form-suggestions', 'mcp-server', 'hosted-mcp', 'command-line'];

const install = 'npm install @koiwu/react-hooklink-ai @koiwu/react-hooklink';
const soon = 'The AI package is new in 1.5. Its version 0.1.0 is in the repository and installs from npm once 1.5 is released.';

const ask = `import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { useDataAnswer, type DataAnswerRequest } from '@koiwu/react-hooklink-ai/data';

/** Your model call: offer \`tool\`, and return the input the model calls it with. */
declare function callMyModel(request: DataAnswerRequest): Promise<unknown>;

export function AskPayments({ file }: { file: File }) {
  const data = useDataSource([file], { columns: { amount: { type: 'decimal', scale: 2 } } });
  const { ask, query, answer, error } = useDataAnswer(data, { model: callMyModel });

  return (
    <>
      <button disabled={data.snapshot.status !== 'ready'} onClick={() => ask('Total by city')}>Ask</button>
      {query && <p>Computed: {JSON.stringify(query)}</p>}
      <ul>{answer?.rows.map((row) => <li key={row.key}>{row.key}: {row.sum ?? row.count}</li>)}</ul>
      {error && <p role="alert">{error.message}</p>}
    </>
  );
}`;

const announce = `import { useStreamAnnouncer, type StreamStatus } from '@koiwu/react-hooklink-ai';

export function Answer({ text, status }: { text: string; status: StreamStatus }) {
  useStreamAnnouncer(text, { status }); // no aria-live on the paragraph
  return <p>{text}</p>;
}`;

const toolCall = `import { ToolCall, type ToolCallData } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function EmailStep({ call, approve, deny }: { call: ToolCallData; approve: () => void; deny: () => void }) {
  return <ToolCall call={call} describe={() => 'send the email'} onApprove={approve} onDeny={deny} />;
}`;

export const aiGuides: Record<AiGuideName, Guide> = {
  'use-data-answer': {
    title: 'useDataAnswer', category: 'AI package', does: 'exact answers from data',
    description: 'Let people ask about a CSV file in React. The model writes a query from the column names, and the data engine computes every figure exactly.',
    lead: 'The model is given column names and types and writes a query. It never sees a row, and it never adds up a number.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'command', code: install + ' @koiwu/react-hooklink-data' },
      { type: 'code', code: ask },
      { type: 'list', items: [
        'Declare decimal columns with their scale. Without it the type is guessed, and values with more places are left out of sums.',
        'A query is one set of filters, at most one `groupBy`, and `sum`, `mean`, `min` or `max`. With none of those it counts rows.',
        'Anything else the model sends is refused and `error` says why. A query only reads.',
        'Every figure is the engine’s exact text. Show it as it is: `Number()` rounds it.',
        '`answer.missing`, `answer.invalid` and `answer.truncated` say what was left out. Show them when they are not zero or false.',
      ] },
      { type: 'links', pages: ['data-engine', 'tool-call'] },
    ],
  },
  'use-stream-announcer': {
    title: 'useStreamAnnouncer', category: 'AI package', does: 'streamed text, read aloud',
    description: 'Make streamed model answers work with screen readers in React: whole sentences are announced, never every token, then that the answer finished.',
    lead: 'A live region around streaming text is read token by token, or not at all. This speaks each sentence once it is complete.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'command', code: install },
      { type: 'code', code: announce },
      { type: 'table', head: ['Option', 'Default', 'What it does'], rows: [
        ['`status`', 'required', '`idle`, `streaming`, `done` or `error`.'],
        ['`mode`', '`sentence`', '`end` speaks the whole answer once, when it is done.'],
        ['`doneMessage`', '`Answer finished`', 'Said after the last sentence. An empty string says nothing.'],
        ['`errorMessage`', '`The answer failed`', 'Said assertively when the status becomes `error`.'],
        ['`container`', 'the page', 'Inside a modal, an element in the modal.'],
      ] },
      { type: 'p', text: 'Only an answer seen streaming is spoken, so finished messages in a history stay quiet.' },
      { type: 'links', pages: ['tool-call', 'recipes'] },
    ],
  },
  'tool-call': {
    title: 'ToolCall', category: 'AI package', does: 'approve what a model runs',
    description: 'A React component for a model’s tool call: its real inputs shown as text, an approval step with named buttons, and each change announced once.',
    lead: 'One tool call a model asked for, with what it will do in full, and nothing run until the person says so.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'command', code: install },
      { type: 'code', code: toolCall },
      { type: 'list', items: [
        'The component runs nothing. Run the tool only from `onApprove`, and check the approval on your server too: a button is not access control.',
        'The buttons are named for the action, submit no form, take no focus and work once.',
        'A change of state is announced once, and an error is shown with `role="alert"`.',
        'Inputs are shown as text, never as markup.',
      ] },
      { type: 'links', pages: ['use-stream-announcer', 'use-data-answer'] },
    ],
  },
  'use-text-stream': {
    title: 'useTextStream', category: 'AI package', does: 'A text stream read into state',
    description: 'Read a streamed model answer into React state: characters split between chunks are joined, renders are throttled, and Stop aborts the request.',
    lead: 'Reads a plain text stream into state: split characters joined, renders throttled, and a Stop that aborts the request.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'command', code: install },
      { type: 'code', code: `import { StreamingText, useTextStream } from '@koiwu/react-hooklink-ai';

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
}` },
      { type: 'list', items: ['`start` takes a function given an `AbortSignal`; pass the signal to your request. It may return a `Response`, a stream or anything you can `for await`.', 'It reads text, not a protocol: decode server-sent events or JSON lines before this.', '`stop` keeps the text that arrived, with `status` `done` and `stopped` true. A new `start` ends the one before.', '`throttleMs` (50) is the most often the text is updated.'] },
      { type: 'links', pages: ['tool-call', 'use-stream-announcer'] },
    ],
  },
  'streaming-text': {
    title: 'StreamingText', category: 'AI package', does: 'Text that arrives in pieces',
    description: 'A React component for streamed model answers: text shown as it arrives, spoken to screen readers in whole sentences, never rendered as markup.',
    lead: 'Text that arrives in pieces, shown as it comes and spoken in whole sentences.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'command', code: install },
      { type: 'code', code: `import { StreamingText, type StreamStatus } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function Reply({ text, status }: { text: string; status: StreamStatus }) {
  return <StreamingText text={text} status={status} />;
}` },
      { type: 'list', items: ['`announce` is `sentence`, `end` or `off` when something else already speaks it.', '`render` draws the text your way, such as from Markdown. The default is plain text.', 'Do not add `aria-live` around it.'] },
      { type: 'links', pages: ['tool-call', 'use-stream-announcer'] },
    ],
  },
  'use-stick-to-bottom': {
    title: 'useStickToBottom', category: 'AI package', does: 'Follow new content',
    description: 'Keep a chat or log at its end while text streams in, let the person scroll up to read, and follow again when they return, with no animation.',
    lead: 'Keeps a scrolling element at its end while content grows, until the person scrolls up to read.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'command', code: install },
      { type: 'code', code: `import { useStickToBottom } from '@koiwu/react-hooklink-ai';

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
}` },
      { type: 'list', items: ['Give the element a height and `overflow: auto`, and `tabIndex={0}` so the keyboard can scroll it.', 'It never animates, so nothing moves on its own.', '`threshold` (24) is how close to the end, in pixels, still counts as there.'] },
      { type: 'links', pages: ['tool-call', 'use-stream-announcer'] },
    ],
  },
  'message-list': {
    title: 'MessageList', category: 'AI package', does: 'A conversation',
    description: 'An accessible React chat message list: authors named, answers spoken in sentences, tool approvals, and scrolling that follows until you scroll up.',
    lead: 'A conversation: messages named by author, answers spoken in sentences, tool approvals and scrolling that follows new text.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'command', code: install },
      { type: 'code', code: `import { MessageList, type Message } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function Chat({ messages, busy }: { messages: Message[]; busy: boolean }) {
  return (
    <div style={{ height: 400, display: 'grid' }}>
      <MessageList messages={messages} status={busy ? 'streaming' : 'done'} />
    </div>
  );
}` },
      { type: 'list', items: ['It holds no messages and talks to no server: pass them in.', 'Give it a height, or it has nothing to scroll in.', '`onApprove` and `onDeny` get the tool call; run the tool only from `onApprove`.', 'System messages are left out unless `showSystem` is set.', 'With `status="error"` it shows “The answer failed”. After the person stops an answer, pass `doneMessage="Answer stopped"`.'] },
      { type: 'links', pages: ['tool-call', 'use-stream-announcer'] },
    ],
  },
  'from-ai-sdk': {
    title: 'fromAISDK', category: 'AI package', does: 'Use it with useChat',
    description: 'Show Vercel AI SDK useChat messages in Hooklink MessageList and ToolCall, with tool approvals, without adding the SDK as a dependency of Hooklink.',
    lead: 'Turns the AI SDK’s `useChat` messages into the messages `MessageList` shows, without depending on the SDK.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'command', code: install },
      { type: 'code', code: `import { fromAISDK, MessageList, statusFromAISDK, type AISDKMessage, type AISDKStatus, type MessageToolCall } from '@koiwu/react-hooklink-ai';

interface Props {
  /** \`messages\`, \`status\` and \`addToolApprovalResponse\` from \`useChat\`. */
  messages: AISDKMessage[];
  status: AISDKStatus;
  addToolApprovalResponse: (response: { id: string; approved: boolean }) => void;
}

export function Chat({ messages, status, addToolApprovalResponse }: Props) {
  const answer = (approved: boolean) => (call: MessageToolCall) => {
    if (call.approvalId) addToolApprovalResponse({ id: call.approvalId, approved });
  };

  return <MessageList messages={fromAISDK(messages)} status={statusFromAISDK(status)} onApprove={answer(true)} onDeny={answer(false)} />;
}` },
      { type: 'list', items: ['Text and tool parts are kept. Reasoning, files, sources and data parts are left out.', 'Tested with AI SDK 7. Approvals need AI SDK 6 or later: on 5, tool calls show but never ask for approval. It imports nothing from the SDK, which stays your app’s own dependency.'] },
      { type: 'links', pages: ['tool-call', 'use-stream-announcer'] },
    ],
  },
  'use-form-suggestions': {
    title: 'useFormSuggestions', category: 'AI package', does: 'Suggestions the person accepts',
    description: 'Let a model suggest values for a React form. Only the fields you name are read, and nothing is written until the person accepts each one.',
    lead: 'Suggestions for a form’s fields from your model, written into the form only when the person accepts them.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'command', code: install },
      { type: 'code', code: `import { useForm } from '@koiwu/react-hooklink';
import { useFormSuggestions, type SuggestionRequest } from '@koiwu/react-hooklink-ai';

/** Your model call: offer \`tool\`, and return the input the model calls it with. */
declare function callMyModel(request: SuggestionRequest): Promise<unknown>;

export function Address({ letter }: { letter: string }) {
  const form = useForm({ initialValues: { city: '' } });
  const help = useFormSuggestions(
    { city: { label: 'City' } },
    { model: callMyModel, onAccept: (name, value) => form.setValue(name, value) },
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
}` },
      { type: 'list', items: ['Nothing is written into the form until `accept`, `acceptAll` or the button from `acceptProps`.', 'Suggestions for fields you did not name, empty ones and values outside `options` are dropped.', 'The number ready is announced; no focus moves.'] },
      { type: 'links', pages: ['tool-call', 'use-stream-announcer'] },
    ],
  },
  'mcp-server': {
    title: 'MCP server', category: 'AI package', does: 'the docs over MCP',
    description: 'Run a local MCP server that answers a coding agent from the docs of the Hooklink versions installed in your project, with no network requests.',
    lead: 'It runs on your machine, reads `node_modules`, and answers from the versions you have installed.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'h', text: 'Claude Code' },
      { type: 'code', code: 'claude mcp add hooklink -- npx -p @koiwu/react-hooklink-ai hooklink-mcp' },
      { type: 'p', text: 'For another client, run `npx -p @koiwu/react-hooklink-ai hooklink-mcp` over stdio in the project folder, or pass `--root <folder>`.' },
      { type: 'table', head: ['Tool', 'What it does'], rows: [
        ['`find_hook`', 'The hooks and components that fit a job, with an example.'],
        ['`get_page`', 'One docs page.'],
        ['`search_docs`', 'Lines of the docs holding every word of a query.'],
        ['`check_snippet`', 'Known traps in code: a decimal column with no scale, a missing stylesheet, the inspector outside development, a total turned into a number.'],
      ] },
      { type: 'links', pages: ['getting-started', 'agent-evals'] },
    ],
  },
  'hosted-mcp': {
    title: 'Hosted MCP server', category: 'AI package', does: 'the docs over HTTP',
    description: 'Connect a coding agent to the Hooklink docs at hooklink.org/mcp over MCP, with nothing to install and no key.',
    lead: '`https://hooklink.org/mcp` answers from the docs of the released Hooklink packages, with nothing to install.',
    blocks: [
      { type: 'h', text: 'Claude Code' },
      { type: 'code', code: 'claude mcp add --transport http hooklink https://hooklink.org/mcp' },
      { type: 'p', text: 'Another client needs the address and the Streamable HTTP transport.' },
      { type: 'list', items: [
        'It has the four tools of the local server.',
        'It answers from released packages, not the versions in your project. For those, use the local server.',
        '`check_snippet` sends your code to the server. Use the local one if it must not leave your machine.',
        'It needs no key and keeps no session.',
      ] },
      { type: 'links', pages: ['mcp-server', 'command-line'] },
    ],
  },
  'command-line': {
    title: 'Command line', category: 'AI package', does: 'the docs in a terminal',
    description: 'Read and search the docs of the installed Hooklink packages from a terminal or a CI job with the hooklink command.',
    lead: 'The MCP server’s lookups for agents and CI jobs that can run a command. It reads the docs installed in your project.',
    blocks: [
      { type: 'p', text: soon },
      { type: 'code', code: 'npx -p @koiwu/react-hooklink-ai hooklink docs' },
      { type: 'code', code: 'npx -p @koiwu/react-hooklink-ai hooklink docs useDebounce' },
      { type: 'code', code: 'npx -p @koiwu/react-hooklink-ai hooklink search scroll lock' },
      { type: 'list', items: [
        '`docs` lists the pages, `docs <name>` prints one, and `search <words>` prints the lines that hold every word.',
        '`--root <folder>` reads another project.',
        'Exit code 0 means found, 1 nothing found, 2 wrong usage.',
        'Keep the `-p @koiwu/react-hooklink-ai`: `npx hooklink` alone could fetch an unrelated package where this one is not installed.',
      ] },
      { type: 'links', pages: ['mcp-server', 'hosted-mcp'] },
    ],
  },
};
