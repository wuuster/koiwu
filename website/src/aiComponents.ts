import type { ComponentDoc } from './components';

/**
 * The pages of the AI package's pieces. They share the component page with the UI and Data packages:
 * a live demo first, then setup, the API table, usage notes and related pages.
 */
export const aiComponentDocs = {
  // ---- Chat and streaming ----
  useTextStream: {
    when: 'Read a plain text response when you need to display partial results and let the reader stop early.',
    group: 'Chat and streaming',
    entry: 'aiHooks',
    does: 'stream a model’s answer into state',
    description: 'useTextStream reads a streamed model answer into React state: characters split across chunks are joined, renders throttled, and Stop keeps the text.',
    lead: 'Read a streamed answer into React state, and stop it cleanly. Split characters are joined, renders are throttled, and Stop aborts the request but keeps what arrived.',
    props: [
      ['returns.text', 'string', 'The text so far.'],
      ['returns.status', "'idle' | 'streaming' | 'done' | 'error'", 'Where the answer is.'],
      ['returns.error', 'Error | null', 'Set when the request or the stream fails, a response that is not OK included.'],
      ['returns.stopped', 'boolean', 'True when `stop` ended the answer before the source did.'],
      ['returns.start', '(request: (signal) => TextSource) => Promise<void>', 'Begins an answer and ends the one before. Pass the signal to your request. It may return a `Response`, a stream or anything you can `for await`.'],
      ['returns.stop', '() => void', 'Aborts the request and keeps the text.'],
      ['returns.reset', '() => void', 'Back to empty and idle.'],
      ['throttleMs', 'number', 'The most often the text is updated, in milliseconds. Default 50.'],
    ],
    notes: [
      'It reads text, not a protocol: decode server-sent events or JSON lines first, or send plain text from your route.',
      'Characters split between two chunks are joined, so a word never shows a broken character.',
      '`stop` sets `status` to `done` and `stopped` to true. Pass `doneMessage="Answer stopped"` to what shows it.',
    ],
    related: ['StreamingText', 'useStickToBottom', 'MessageList'],
    example: {
      intro: 'Your route streams plain text, such as the `/api/answer` route on the AI overview page, and the hook reads it. Stop aborts the fetch, and the route passes the abort on to the model.',
      code: `import { StreamingText, useTextStream } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function Ask() {
  const { text, status, error, start, stop } = useTextStream();
  const ask = (question: string) =>
    start((signal) =>
      fetch('/api/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question }),
        signal,
      }),
    );

  return (
    <section aria-label="Ask the assistant">
      <button type="button" onClick={status === 'streaming' ? stop : () => ask('What is a debounce?')}>
        {status === 'streaming' ? 'Stop' : 'Ask'}
      </button>
      <StreamingText text={text} status={status} />
      {error && <p role="alert">{error.message}</p>}
    </section>
  );
}`,
    },
  },
  StreamingText: {
    when: 'Display a single answer as it arrives without reading each token aloud.',
    group: 'Chat and streaming',
    entry: 'ai',
    does: 'show a streamed answer, spoken in sentences',
    description: 'StreamingText shows a streamed model answer as it arrives and tells screen readers each sentence once it is complete. Model text is never rendered as markup.',
    lead: 'Shows an answer as it arrives, and tells screen readers each sentence once it is complete, then that the answer has finished.',
    props: [
      ['text', 'string', 'The answer so far.'],
      ['status', 'StreamStatus', '`idle`, `streaming`, `done` or `error`.'],
      ['announce', "'sentence' | 'end' | 'off'", 'How screen readers hear it. `end` speaks the whole answer once; `off` when something else speaks it. Default `sentence`.'],
      ['render', '(text: string) => ReactNode', 'Draws the text your way, such as with a Markdown renderer you trust. Plain text by default.'],
      ['doneMessage', 'string', 'Said after the last sentence. Default “Answer finished”. An empty string says nothing.'],
      ['errorMessage', 'string', 'Said assertively when the status becomes `error`. Default “The answer failed”.'],
      ['container', 'HTMLElement | null', 'Inside a modal, an element in the modal, so announcements are read there.'],
    ],
    notes: [
      'A live region around streaming text is read token by token, or not at all. Do not add `aria-live` around this, or it is read twice.',
      'Model text is shown as text. Markup in it is never rendered unless your `render` does so.',
    ],
    related: ['useTextStream', 'useStreamAnnouncer', 'MessageList'],
    example: {
      intro: 'Show model text as Markdown with a renderer you trust. Without `render`, it is plain text.',
      code: `import Markdown from 'react-markdown'; // or any renderer you trust with model text
import { StreamingText, type StreamStatus } from '@koiwu/react-hooklink-ai';

export function Reply({ text, status }: { text: string; status: StreamStatus }) {
  return <StreamingText text={text} status={status} render={(t) => <Markdown>{t}</Markdown>} />;
}`,
    },
  },
  useStickToBottom: {
    when: 'Follow new content in a scrolling panel while letting readers move back through earlier entries.',
    group: 'Chat and streaming',
    entry: 'aiHooks',
    does: 'follow a chat as it grows',
    description: 'useStickToBottom keeps a chat or log at its newest line while text streams in, stops when the reader scrolls up, and follows again when they return.',
    lead: 'Keeps a chat or log at its newest line while text streams in. It stops when the reader scrolls up to read, and follows again when they come back. It never animates.',
    props: [
      ['returns.ref', '(node: HTMLElement | null) => void', 'Put it on the element that scrolls.'],
      ['returns.atBottom', 'boolean', 'False once the reader has scrolled away from the end: offer them a way back.'],
      ['returns.scrollToBottom', '() => void', 'Back to the end, following again.'],
      ['threshold', 'number', 'How close to the end, in pixels, still counts as there. Default 24.'],
    ],
    notes: [
      'Give the element a height, `overflow: auto`, and `tabIndex={0}` so the keyboard can scroll it.',
      'It never animates, so nothing moves on its own beyond following new text.',
      'It does its work once per frame and looks only at what was added, however fast text arrives.',
    ],
    related: ['MessageList', 'useTextStream'],
  },
  MessageList: {
    when: 'Show a conversation when your application already manages messages and requests.',
    group: 'Chat and streaming',
    entry: 'ai',
    does: 'an accessible chat',
    description: 'MessageList shows a conversation: messages named by author, answers spoken to screen readers in sentences, tool calls to approve, and scrolling that follows.',
    lead: 'A whole conversation in one component. Each message is named by its author, answers are spoken in sentences, tool calls wait for approval, and the view follows new text until the reader scrolls up.',
    props: [
      ['messages', 'Message[]', '`{ id, role, parts }`, each part `{ type: \'text\', text }` or `{ type: \'tool\', call }`.'],
      ['status', 'StreamStatus', 'The state of the last assistant message.'],
      ['onApprove', '(call: MessageToolCall) => void', 'Run the tool here, and only here.'],
      ['onDeny', '(call, reason?) => void', 'Tell the model the call was refused.'],
      ['describe', '(call) => string', 'A short sentence for what a call does, used in its title and buttons.'],
      ['renderText', '(text, message) => ReactNode', 'Draws text your way, such as with a Markdown renderer.'],
      ['announce', "'sentence' | 'end' | 'off'", 'How answers are spoken. Default `sentence`.'],
      ['doneMessage', 'string', 'Said after an answer, such as “Answer stopped” once the person has stopped it.'],
      ['showSystem', 'boolean', 'System messages are instructions to the model and are left out unless this is set.'],
      ['labels', 'Partial<MessageListLabels>', 'Every visible and spoken word, for translation.'],
    ],
    notes: [
      'It holds no messages and talks to no server: pass them in, from your own state or from `fromAISDK`.',
      'Give its parent a height, or it has nothing to scroll in.',
      'It has no Stop button of its own, since your code owns the request. Put one beside it, such as with `useTextStream`’s `stop`, or the `stop` of `useChat`.',
      'Only the answer being written is spoken, the sentence before a tool call included. A loaded history stays quiet.',
      'With `status="error"` it shows “The answer failed” as an alert. Focus stays in the list after “Jump to latest”.',
    ],
    related: ['fromAISDK', 'ToolCall', 'StreamingText', 'useStickToBottom'],
    example: {
      intro: 'MessageList holds no state, so it works with any backend: keep the messages in your state, and run a tool only from `onApprove`. With the Vercel AI SDK, use `fromAISDK` instead.',
      code: `import { useState } from 'react';
import { MessageList, type Message, type MessageToolCall } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function Chat({ send }: { send: (messages: Message[]) => Promise<Message[]> }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);

  const run = async (next: Message[]) => {
    setMessages(next);
    setBusy(true);
    try {
      setMessages(await send(next));
    } finally {
      setBusy(false);
    }
  };
  const approve = (call: MessageToolCall) => {
    /* run the tool on your server, check the approval there too, then add its result */
  };
  const deny = (call: MessageToolCall) => {
    /* tell the model the call was refused */
  };

  return (
    <div style={{ height: 480, display: 'grid' }}>
      <MessageList messages={messages} status={busy ? 'streaming' : 'done'} onApprove={approve} onDeny={deny} />
    </div>
  );
}`,
    },
  },
  fromAISDK: {
    when: 'Connect an existing AI SDK conversation to Hooklink message components.',
    group: 'Chat and streaming',
    entry: 'aiHooks',
    does: 'use Hooklink’s chat with the AI SDK',
    description: 'fromAISDK shows the Vercel AI SDK’s useChat messages in Hooklink’s MessageList, tool approvals included, without Hooklink depending on the SDK.',
    lead: 'Turns the Vercel AI SDK’s `useChat` messages into the messages `MessageList` shows, tool approvals included. Hooklink imports nothing from the SDK.',
    props: [
      ['fromAISDK(messages)', 'AISDKMessage[] => Message[]', 'Text and tool parts, with their approval states.'],
      ['statusFromAISDK(status)', 'AISDKStatus => StreamStatus', '`submitted` and `streaming` become `streaming`, `ready` becomes `done`.'],
    ],
    notes: [
      'Tested end to end with AI SDK 7, `useChat` and a mock model: approve, deny and a tool that fails.',
      'Approvals need AI SDK 6 or later. On 5, tool calls show but never ask for approval.',
      'Reasoning, files, sources and data parts are left out.',
    ],
    related: ['MessageList', 'ToolCall'],
    example: {
      intro: "With `useChat` from `@ai-sdk/react`, approvals answered by `addToolApprovalResponse`. On the server, give the tools that need a person’s yes an approval in `streamText`, as Hooklink’s own test does with `toolApproval: { delete_file: 'user-approval' }`. Check the names against your AI SDK version.",
      code: `import { useChat } from '@ai-sdk/react';
import { lastAssistantMessageIsCompleteWithApprovalResponses } from 'ai';
import { fromAISDK, MessageList, statusFromAISDK, type MessageToolCall } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function Chat() {
  const { messages, status, addToolApprovalResponse } = useChat({
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses,
  });
  const answer = (approved: boolean) => (call: MessageToolCall) => {
    if (call.approvalId) addToolApprovalResponse({ id: call.approvalId, approved });
  };

  return (
    <div style={{ height: 480, display: 'grid' }}>
      <MessageList
        messages={fromAISDK(messages)}
        status={statusFromAISDK(status)}
        onApprove={answer(true)}
        onDeny={answer(false)}
      />
    </div>
  );
}`,
    },
  },
  useStreamAnnouncer: {
    when: 'Add sentence announcements to a streaming view that already renders its own text.',
    group: 'Chat and streaming',
    entry: 'aiHooks',
    does: 'read streamed text aloud in sentences',
    description: 'useStreamAnnouncer tells screen readers each sentence of a streamed answer once it is complete, then that it finished, never every token.',
    lead: 'Speaks each sentence of a streamed answer once it is complete, then says it has finished. A live region around streaming text is read token by token, or not at all.',
    props: [
      ['text', 'string', 'The answer so far.'],
      ['options.status', 'StreamStatus', 'Required: `idle`, `streaming`, `done` or `error`.'],
      ['options.mode', "'sentence' | 'end'", '`end` speaks the whole answer once, when it is done. Default `sentence`.'],
      ['options.doneMessage', 'string', 'Said after the last sentence. Default “Answer finished”. An empty string says nothing.'],
      ['options.errorMessage', 'string', 'Said assertively when the status becomes `error`. Default “The answer failed”.'],
      ['options.container', 'HTMLElement | null', 'Inside a modal, an element in the modal.'],
    ],
    notes: [
      'Built on core’s `useAnnouncer`. Use it with your own markup; `StreamingText` and `MessageList` already do.',
      'Only an answer seen streaming is spoken, so finished messages in a history stay quiet.',
      'A sentence ends at `.`, `!` or `?` before a space, at a new line, or when the answer ends.',
    ],
    related: ['StreamingText', 'MessageList'],
  },
  // ---- Tools, data and forms ----
  ToolCall: {
    when: 'Give someone a chance to inspect an action before deciding whether it should run.',
    group: 'Tools, data and forms',
    entry: 'ai',
    does: 'approve what a model wants to run',
    description: 'ToolCall shows a model’s tool call with its real inputs as text and waits for a person to approve or deny it. It runs nothing itself.',
    lead: 'Shows a tool call with its real inputs as text, and waits for a person to approve or deny it. Nothing runs until they do.',
    props: [
      ['call', 'ToolCallData', '`{ name, input, state, output?, error? }`, with `state` one of `input-streaming`, `awaiting-approval`, `running`, `done`, `error` or `denied`.'],
      ['describe', '(call) => string', 'A short sentence for what it does, such as “send the email to Dana”. Used as its title and in the buttons’ names. The tool’s name by default.'],
      ['onApprove', '() => void', 'Runs the call. Without it there is no Approve button.'],
      ['onDeny', '(reason?) => void', 'Refuses the call.'],
      ['labels', 'Partial<ToolCallLabels>', 'The buttons’ words and the name of each state.'],
      ['children', 'ReactNode', 'Shown after the inputs, such as your own view of the output.'],
    ],
    notes: [
      'A button is not access control. Run the tool only from `onApprove`, and check the approval on your server too.',
      'The buttons are named for the action, submit no form, take no focus and work once.',
      'Each change of state is announced once, and an error is shown with `role="alert"`.',
      'Inputs are shown as text, never as markup.',
    ],
    related: ['MessageList', 'useDataAnswer'],
    example: {
      intro: 'The call comes from your model. Run the tool only from `onApprove`, and check on your server that the person approved it.',
      code: `import { ToolCall, type ToolCallData } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';

export function SendEmailStep({ call, send, refuse }: { call: ToolCallData; send: () => void; refuse: () => void }) {
  return (
    <ToolCall
      call={call}
      describe={(c) => 'send the email to ' + (c.input as { to: string }).to}
      onApprove={send}
      onDeny={refuse}
    />
  );
}`,
    },
  },
  useDataAnswer: {
    when: 'Let people ask questions about an open dataset while keeping calculations in the data engine.',
    group: 'Tools, data and forms',
    entry: 'aiData',
    does: 'computed answers about your data',
    description: 'useDataAnswer lets people ask about a CSV in plain words. The model writes a query from column names alone, and the data engine computes every figure.',
    lead: 'Answers plain-word questions about a file with figures the engine computes. The model sees only the column names and types and writes a query. The data engine computes every figure, so the model adds up nothing and no row is sent to it.',
    props: [
      ['data', 'UseDataSource', 'From `useDataSource`.'],
      ['options.model', '(request) => Promise<unknown>', 'Your model call. Offer it `request.tool` with `request.question`, and return the input the model calls the tool with, or `null`.'],
      ['options.maxGroups', 'number', 'The most groups an answer lists. Default 100.'],
      ['returns.ask', '(question: string) => Promise<void>', 'Asks, ending the question before.'],
      ['returns.status', "'idle' | 'asking' | 'done' | 'error'", 'Where the question is.'],
      ['returns.query', 'DataQuery | null', 'The checked query. Show it, so people see what was computed.'],
      ['returns.answer', 'DataAnswer | null', '`rows` with `key`, `count` and the measure, plus `missing`, `invalid`, `truncated` and `revision`.'],
      ['returns.error', 'Error | null', 'Why a query was refused or failed.'],
    ],
    notes: [
      'The model is given column names and types. It never sees a row, and it never adds up a number.',
      'A query is one set of filters, at most one `groupBy`, and `sum`, `mean`, `min` or `max`. With none of those it counts rows. Anything else is refused and `error` says why. A query only reads.',
      'Every figure is the engine’s text. Show it as it is: `Number()` rounds it.',
      'Counts, and sums of `integer` and `decimal` columns, are exact, and a mean is rounded. A `number` column is floating point, where 0.1 + 0.2 gives 0.30000000000000004: declare money as `decimal`.',
      'Declare decimal columns with their scale. Without it the type is guessed, and values with more places are left out of sums.',
      'Imported from `@koiwu/react-hooklink-ai/data`, with the data package as a peer.',
    ],
    related: ['useDataSource', 'DataTable', 'ToolCall'],
    example: {
      intro: '`model` sends the tool and the question to your route, such as the `/api/tool` route on the AI overview page, and returns the input the model called the tool with. Hooklink checks it against the columns before anything runs.',
      code: `import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { useDataAnswer, type DataAnswerRequest } from '@koiwu/react-hooklink-ai/data';

const askModel = async ({ tool, question, signal }: DataAnswerRequest) => {
  const response = await fetch('/api/tool', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tool, prompt: question }),
    signal,
  });
  if (!response.ok) throw new Error('The model call failed');
  return response.json(); // the query the model wrote, or null
};

export function AskPayments({ file }: { file: File }) {
  const data = useDataSource([file], { columns: { amount: { type: 'decimal', scale: 2 } } });
  const { ask, status, query, answer, error } = useDataAnswer(data, { model: askModel });

  return (
    <section aria-label="Ask about payments">
      <button disabled={data.snapshot.status !== 'ready' || status === 'asking'} onClick={() => ask('Total amount by city')}>
        Total by city
      </button>
      {query && <p>Computed: <code>{JSON.stringify(query)}</code></p>}
      <ul>{answer?.rows.map((row) => <li key={row.key}>{row.key}: {row.sum}</li>)}</ul>
      {answer && answer.missing > 0 && <p>{answer.missing} empty cells were left out.</p>}
      {error && <p role="alert">{error.message}</p>}
    </section>
  );
}`,
    },
  },
  useFormSuggestions: {
    when: 'Offer a first draft of several fields while leaving each decision to the person filling out the form.',
    group: 'Tools, data and forms',
    entry: 'aiHooks',
    does: 'form suggestions a person accepts',
    description: 'useFormSuggestions lets a model suggest values for the form fields you name. Nothing is written into the form until the person accepts each suggestion.',
    lead: 'Let a model suggest values for the fields you name, from a letter, an email or a pasted note. Nothing is written into the form until the person accepts each suggestion.',
    props: [
      ['fields', 'Record<name, { label, options? }>', 'The only fields the model is offered. `options` are the only values allowed.'],
      ['options.model', '(request) => Promise<unknown>', 'Your model call. Offer it `request.tool` with `request.context`, and return the input it calls the tool with.'],
      ['options.onAccept', '(name, value) => void', 'Called only when the person accepts. Write the value into your form here.'],
      ['options.readyMessage', '(count: number) => string', 'Announced when suggestions arrive.'],
      ['options.errorMessage', 'string', 'Announced when the request fails.'],
      ['options.labels.accept', '(field, value) => string', 'The accept button’s name, for translation.'],
      ['returns', '{ suggest, status, error, suggestions, accept, acceptAll, dismiss, reset, acceptProps }', '`acceptProps(name)` gives the button that accepts one suggestion.'],
    ],
    notes: [
      'Nothing is written into the form until `accept`, `acceptAll` or the button from `acceptProps`.',
      'Suggestions for fields you did not name, empty ones and values outside `options` are dropped.',
      'Each accept button’s name starts with its visible words, so voice control works. The number ready is announced, and so is a failure; focus never moves.',
      'Values are strings.',
    ],
    related: ['ToolCall', 'TextField'],
    example: {
      intro: '`model` sends the tool and the pasted text to your route, such as the `/api/tool` route on the AI overview page. Only the fields you name are offered.',
      code: `import { useForm } from '@koiwu/react-hooklink';
import { useFormSuggestions, type SuggestionRequest } from '@koiwu/react-hooklink-ai';

const askModel = async ({ tool, context, signal }: SuggestionRequest) => {
  const response = await fetch('/api/tool', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tool, prompt: context }),
    signal,
  });
  if (!response.ok) throw new Error('The model call failed');
  return response.json();
};

export function Address({ letter }: { letter: string }) {
  const form = useForm({ initialValues: { city: '' } });
  const help = useFormSuggestions(
    { city: { label: 'City' } },
    { model: askModel, onAccept: (name, value) => form.setValue(name, value), getValue: (name) => form.getValue(name) },
  );

  return (
    <form {...form.formProps}>
      <label>
        City <input {...form.field('city')} />
      </label>
      {help.suggestions.city && <button {...help.acceptProps('city')}>Use {help.suggestions.city}</button>}
      <button type="button" onClick={() => help.suggest(letter)}>Suggest</button>
    </form>
  );
}`,
    },
  },
} satisfies Record<string, ComponentDoc>;
