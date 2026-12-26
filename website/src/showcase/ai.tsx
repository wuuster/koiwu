import { type ComponentType, type ReactNode, useEffect, useRef, useState } from 'react';
import { useForm, useInterval } from '@koiwu/react-hooklink';
import {
  fromAISDK,
  MessageList,
  StreamingText,
  statusFromAISDK,
  ToolCall,
  useFormSuggestions,
  useStickToBottom,
  useStreamAnnouncer,
  useTextStream,
  type AISDKMessage,
  type Message,
  type MessageToolCall,
  type SuggestionRequest,
  type ToolCallData,
} from '@koiwu/react-hooklink-ai';
import { useDataAnswer, type DataAnswerRequest } from '@koiwu/react-hooklink-ai/data';
import '@koiwu/react-hooklink-ai/styles.css';
import type { UseDataSource } from '@koiwu/react-hooklink-data/react';
import { TextField } from '@koiwu/react-hooklink-ui/forms';
import type { ComponentName } from '../components';
import './ai.css';

// Every demo here uses a scripted model: fixed answers, streamed a few words at a time. No AI call is made,
// so the pages work offline and show the same thing each time. In an app, the function you pass is your model call.

// #region c-useTextStream c-StreamingText c-useStreamAnnouncer c-MessageList
/** A scripted model for this demo: it streams a fixed answer, a few words at a time. No AI call is made. */
const scriptedAnswer = (text: string, signal: AbortSignal): ReadableStream<string> => {
  const words = text.split(/(?<= )/);
  let index = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  return new ReadableStream<string>({
    start(controller) {
      const next = () => {
        if (signal.aborted) return;
        if (index >= words.length) return controller.close();
        controller.enqueue(words[index++]!);
        timer = setTimeout(next, 70);
      };
      signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
      next();
    },
    cancel: () => clearTimeout(timer),
  });
};
// #endregion

// #region c-useTextStream c-StreamingText c-useStreamAnnouncer
const ANSWER =
  'A debounce waits until input has paused before it acts. Type in a search box and the request goes once you stop, not on every key. ' +
  'useDebounce gives you the value after the pause. Pick a delay around 300 milliseconds for search.';
// #endregion

// #region c-useTextStream
function UseTextStreamDemo() {
  const { text, status, stopped, start, stop, reset } = useTextStream();
  const ask = () => start((signal) => scriptedAnswer(ANSWER, signal));

  return (
    <div className="stack">
      <div className="row">
        <button type="button" onClick={status === 'streaming' ? stop : ask}>{status === 'streaming' ? 'Stop' : 'Ask'}</button>
        <button type="button" onClick={reset} disabled={status === 'streaming' || !text}>Clear</button>
      </div>
      <p className="ai-answer">{text || 'Press Ask to stream an answer.'}</p>
      <p className="lnote">Status: <code>{status}</code>{stopped && ', stopped'}</p>
    </div>
  );
}
// #endregion

// #region c-StreamingText
function StreamingTextDemo() {
  const { text, status, stopped, start, stop } = useTextStream();
  const [announce, setAnnounce] = useState<'sentence' | 'end' | 'off'>('sentence');
  const ask = () => start((signal) => scriptedAnswer(ANSWER, signal));

  return (
    <div className="stack">
      <div className="row" role="group" aria-label="How screen readers hear it">
        {(['sentence', 'end', 'off'] as const).map((mode) => (
          <button key={mode} type="button" aria-pressed={announce === mode} onClick={() => setAnnounce(mode)}>{mode}</button>
        ))}
      </div>
      <button type="button" onClick={status === 'streaming' ? stop : ask}>{status === 'streaming' ? 'Stop' : 'Ask'}</button>
      <StreamingText text={text} status={status} announce={announce} doneMessage={stopped ? 'Answer stopped' : undefined} />
    </div>
  );
}
// #endregion

// #region c-useStreamAnnouncer
function UseStreamAnnouncerDemo() {
  const { text, status, start } = useTextStream();
  // The paragraph has no aria-live: the hook says each sentence once it is complete.
  useStreamAnnouncer(text, { status });

  return (
    <div className="stack">
      <button type="button" disabled={status === 'streaming'} onClick={() => start((signal) => scriptedAnswer(ANSWER, signal))}>Ask</button>
      <p className="ai-answer">{text || 'Press Ask, and watch what a screen reader is told.'}</p>
    </div>
  );
}
// #endregion

// #region c-useStickToBottom
function UseStickToBottomDemo() {
  const [lines, setLines] = useState(['Build started.']);
  const [running, setRunning] = useState(true);
  const { ref, atBottom, scrollToBottom } = useStickToBottom();
  useInterval(() => setLines((all) => {
    // Only the last lines are kept, so a tab left open does not grow for ever.
    const step = Number(/^Step (\d+)/.exec(all.at(-1)!)?.[1] ?? 0) + 1;
    return [...all.slice(-49), `Step ${step}: checked ${step * 7} files.`];
  }), running ? 400 : null);

  return (
    <div className="stack">
      <button type="button" onClick={() => setRunning((on) => !on)}>{running ? 'Pause the log' : 'Resume the log'}</button>
      <div ref={ref} className="ai-log" role="region" aria-label="Build log" tabIndex={0}>
        {lines.map((line, i) => <p key={i}>{line}</p>)}
      </div>
      {!atBottom && <button type="button" onClick={scrollToBottom}>Jump to latest</button>}
    </div>
  );
}
// #endregion

// #region c-MessageList
const QUESTION = 'Can you clean up my downloads folder?';
const question: Message = { id: 'q', role: 'user', parts: [{ type: 'text', text: QUESTION }] };
const files = ['setup-2024.dmg', 'old-installer.pkg', 'driver-3.1.zip'];

function MessageListDemo() {
  const first = useTextStream();
  const second = useTextStream();
  const [call, setCall] = useState<MessageToolCall | null>(null);
  const tool = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(tool.current), []);

  const ask = () => {
    clearTimeout(tool.current);
    setCall(null);
    second.reset();
    first.start((signal) => scriptedAnswer('I found 3 installers older than a year. I can delete them for you.', signal));
  };
  // When the first answer has finished, the scripted model asks to run a tool.
  useEffect(() => {
    if (first.status === 'done' && !first.stopped && !call) {
      setCall({ id: 'call-1', name: 'delete_files', state: 'awaiting-approval', input: { folder: '~/Downloads', files } });
    }
  }, [first.status, first.stopped, call]);

  const approve = () => {
    setCall((c) => c && { ...c, state: 'running' });
    // Nothing is deleted: the scripted tool only waits, then reports.
    tool.current = setTimeout(() => {
      setCall((c) => c && { ...c, state: 'done', output: { deleted: files.length } });
      second.start((signal) => scriptedAnswer('Done. I deleted the 3 installers and left everything else.', signal));
    }, 700);
  };
  const deny = () => {
    setCall((c) => c && { ...c, state: 'denied' });
    second.start((signal) => scriptedAnswer('All right, I left them where they are.', signal));
  };

  const answer: Message = {
    id: 'a',
    role: 'assistant',
    parts: [
      { type: 'text', text: first.text },
      ...(call ? [{ type: 'tool' as const, call }] : []),
      ...(second.text ? [{ type: 'text' as const, text: second.text }] : []),
    ],
  };
  const streaming = first.status === 'streaming' || second.status === 'streaming';
  const busy = streaming || call?.state === 'running';
  const messages = first.status === 'idle' ? [] : [question, answer];

  return (
    <div className="stack">
      <div className="row">
        <button type="button" onClick={ask} disabled={busy}>Ask “{QUESTION}”</button>
        {streaming && <button type="button" onClick={() => { first.stop(); second.stop(); }}>Stop</button>}
      </div>
      <div className="ai-chat">
        <MessageList
          messages={messages}
          status={streaming ? 'streaming' : 'done'}
          doneMessage={first.stopped || second.stopped ? 'Answer stopped' : undefined}
          describe={(c) => `delete ${(c.input as { files: string[] }).files.length} files in Downloads`}
          onApprove={approve}
          onDeny={deny}
        />
      </div>
    </div>
  );
}
// #endregion

// #region c-fromAISDK
/** Messages in the shape the AI SDK's useChat returns them, as a scripted conversation. */
const chat: AISDKMessage[] = [
  { id: 'm1', role: 'user', parts: [{ type: 'text', text: 'Delete the old installer in Downloads.' } as never] },
  {
    id: 'm2',
    role: 'assistant',
    parts: [
      { type: 'text', text: 'I can delete old-installer.pkg.' } as never,
      { type: 'tool-delete_file', toolCallId: 'call-1', state: 'approval-requested', input: { path: '~/Downloads/old-installer.pkg' }, approval: { id: 'approval-1' } } as never,
    ],
  },
];

function FromAISDKDemo() {
  const [messages, setMessages] = useState(chat);
  // What `addToolApprovalResponse` does in useChat: record the answer on the tool part. The scripted tool then finishes.
  const answer = (approved: boolean) => () =>
    setMessages((all) =>
      all.map((m) => ({
        ...m,
        parts: m.parts.map((p) =>
          p.type === 'tool-delete_file'
            ? ({ ...p, state: approved ? 'output-available' : 'output-denied', approval: { id: 'approval-1', approved }, output: approved ? { deleted: true } : undefined } as never)
            : p,
        ),
      })),
    );

  return (
    <div className="ai-split">
      <figure>
        <figcaption>From useChat</figcaption>
        <pre tabIndex={0} aria-label="The AI SDK messages">{JSON.stringify(messages[1]!.parts, null, 2)}</pre>
      </figure>
      <div className="ai-chat">
        <MessageList messages={fromAISDK(messages)} status={statusFromAISDK('ready')} onApprove={answer(true)} onDeny={answer(false)} />
      </div>
    </div>
  );
}
// #endregion

// #region c-ToolCall
function ToolCallDemo() {
  const [call, setCall] = useState<ToolCallData>({
    name: 'send_email',
    state: 'awaiting-approval',
    input: { to: 'dana@example.com', subject: 'Thursday’s review', body: 'Moving our review to 3 PM. Does that still work?' },
  });
  const [log, setLog] = useState<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const approve = () => {
    setCall((c) => ({ ...c, state: 'running' }));
    // The scripted tool sends nothing: it waits, then reports.
    timer.current = setTimeout(() => {
      setLog((l) => [...l, 'send_email ran, after approval.']);
      setCall((c) => ({ ...c, state: 'done', output: { sent: true } }));
    }, 700);
  };

  return (
    <div className="stack">
      <ToolCall
        call={call}
        describe={(c) => `send the email to ${(c.input as { to: string }).to}`}
        onApprove={approve}
        onDeny={() => setCall((c) => ({ ...c, state: 'denied' }))}
      />
      <p className="lnote">Tool log: {log.length ? log.join(' ') : 'nothing has run.'}</p>
    </div>
  );
}
// #endregion

// #region c-useDataAnswer
/** A scripted model: each question maps to the query a model would write from the column names. No AI call is made. */
const scriptedQueries: Record<string, unknown> = {
  'Total amount by city': { groupBy: 'city', sum: 'amount' },
  'Mean amount by category': { groupBy: 'category', mean: 'amount' },
  'How many orders were returned?': { filter: [{ column: 'status', op: 'equals', value: 'Returned' }] },
};
const scriptedModel = async ({ question }: DataAnswerRequest) => scriptedQueries[question] ?? null;

function UseDataAnswerDemo({ data }: { data: UseDataSource }) {
  const { ask, status, query, answer, error } = useDataAnswer(data, { model: scriptedModel, maxGroups: 8 });
  const ready = data.snapshot.status === 'ready';

  return (
    <div className="stack">
      <div className="row" role="group" aria-label="Questions">
        {Object.keys(scriptedQueries).map((q) => (
          <button key={q} type="button" disabled={!ready || status === 'asking'} onClick={() => ask(q)}>{q}</button>
        ))}
      </div>
      {query && <p className="lnote">The model wrote: <code>{JSON.stringify(query)}</code></p>}
      {answer && (
        <table className="ai-table">
          <thead><tr><th scope="col">{query?.groupBy ?? 'Rows'}</th><th scope="col">Orders</th><th scope="col">Figure</th></tr></thead>
          <tbody>
            {answer.rows.map((row) => (
              <tr key={row.key ?? 'all'}><th scope="row">{row.key ?? 'All matching'}</th><td>{row.count}</td><td>{row.sum ?? row.mean ?? '—'}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {answer && (answer.missing > 0 || answer.invalid > 0 || answer.truncated) && <p className="lnote">{answer.missing} empty and {answer.invalid} invalid values left out{answer.truncated ? ', and more groups than shown' : ''}.</p>}
      {error && <p role="alert">{error.message}</p>}
    </div>
  );
}
// #endregion

// #region c-useFormSuggestions
const letter = 'Hi, it’s Dana Reyes. Please send the contract to 12 Harbor Street, Boston. Thanks!';
/** A scripted model: it returns the values it would read from the letter. No AI call is made. */
const suggestFromLetter = async ({ context }: SuggestionRequest) =>
  context.includes('Dana') ? { name: 'Dana Reyes', street: '12 Harbor Street', city: 'Boston' } : {};

function UseFormSuggestionsDemo() {
  const form = useForm({ initialValues: { name: '', street: '', city: '' } });
  const help = useFormSuggestions(
    { name: { label: 'Name' }, street: { label: 'Street' }, city: { label: 'City' } },
    { model: suggestFromLetter, onAccept: (name, value) => form.setValue(name, value), getValue: (name) => form.getValue(name) },
  );

  return (
    <form {...form.formProps} className="stack">
      <blockquote className="ai-letter">{letter}</blockquote>
      <button type="button" onClick={() => help.suggest(letter)} disabled={help.status === 'asking'}>Suggest from the letter</button>
      {(['name', 'street', 'city'] as const).map((name) => (
        <div key={name} className="ai-suggest">
          <TextField form={form} name={name} label={name[0]!.toUpperCase() + name.slice(1)} />
          {help.suggestions[name] && <button {...help.acceptProps(name)}>Use {help.suggestions[name]}</button>}
        </div>
      ))}
      {Object.keys(help.suggestions).length > 1 && <button type="button" onClick={help.acceptAll}>Accept all</button>}
    </form>
  );
}
// #endregion

/** What the page's live regions are told, listed as it happens: what a screen reader would read. */
function Heard({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<Array<{ id: number; text: string; urgent: boolean }>>([]);
  useEffect(() => {
    let id = 0;
    const observer = new MutationObserver((records) => {
      const added: Array<{ id: number; text: string; urgent: boolean }> = [];
      for (const record of records) {
        const region = record.target instanceof HTMLElement ? record.target : null;
        if (!region?.closest('[data-hooklink-live]')) continue;
        const role = region.getAttribute('role');
        if (role !== 'status' && role !== 'alert') continue;
        for (const node of record.addedNodes) if (node.textContent) added.push({ id: id++, text: node.textContent, urgent: role === 'alert' });
      }
      if (added.length) setLines((all) => [...all, ...added].slice(-8));
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  return (
    <div className="ai-with-heard">
      <div>{children}</div>
      <figure className="ai-heard">
        <figcaption>What a screen reader is told</figcaption>
        {lines.length ? (
          <ol>{lines.map((line) => <li key={line.id}>{line.urgent && <b>Urgent: </b>}{line.text}</li>)}</ol>
        ) : (
          <p>Nothing yet.</p>
        )}
      </figure>
    </div>
  );
}

const heard = (Demo: ComponentType) => () => <Heard><Demo /></Heard>;

/** The live demo of each AI piece, as plain demos or with the page's data. */
export const aiDemos: Partial<Record<ComponentName, ComponentType>> = {
  useTextStream: UseTextStreamDemo,
  StreamingText: heard(StreamingTextDemo),
  useStickToBottom: UseStickToBottomDemo,
  MessageList: heard(MessageListDemo),
  fromAISDK: FromAISDKDemo,
  useStreamAnnouncer: heard(UseStreamAnnouncerDemo),
  ToolCall: heard(ToolCallDemo),
  useFormSuggestions: heard(UseFormSuggestionsDemo),
};
export const aiDataDemos: Partial<Record<ComponentName, ComponentType<{ data: UseDataSource }>>> = {
  useDataAnswer: UseDataAnswerDemo,
};

/** The scripted chat at the top of the AI overview and the home page. */
export const AiChat = heard(MessageListDemo);
