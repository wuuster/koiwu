import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useAnnouncer } from '@koiwu/react-hooklink';
import { MessageList, type Message, useTextStream } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css';
import { ASK_URL, MAX_BODY, MAX_TURN, questionProblem } from './ask';
import { AnswerText, spoken } from './askText';
import { Icon } from './Controls';
import type { Route } from './seo';

interface Turn {
  id: string;
  question: string;
  /** The answer once the next question is asked. Until then it is in the stream. */
  answer: string;
  /** Given by the server, to tie a thumb to. */
  answerId?: string;
  /** What became of the thumb. Only `sent` ends it: a failed one can be tried again. */
  rating?: 'sending' | 'sent' | 'failed';
}

const EXAMPLES = ['How do I debounce a search box?', 'Does Hooklink work with Next.js?', 'How do I open a large CSV file?'];
const NOT_SENT = 'That didn’t send. Try again?';
const newChat = () => crypto.randomUUID();

/**
 * Questions about Hooklink, answered from this site's pages. The chat is kept while this is mounted, so it is
 * still there when the panel is opened again, and is gone when the tab closes.
 */
export default function AskPanel({ open, onClose, route, asked }: {
  open: boolean;
  onClose: () => void;
  route: Route;
  /** A question to put in the box, such as a search that found nothing. */
  asked: string;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  // While the panel is open the rest of the page is out of reach, so what is announced has to be inside it.
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const announce = useAnnouncer({ container });
  const thanks = useRef<HTMLSpanElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState('');
  const [chat, setChat] = useState(newChat);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [problem, setProblem] = useState('');
  const stream = useTextStream();
  const busy = stream.status === 'streaming';
  const last = turns.at(-1);
  const failed = problem || 'The answer failed. Try again.';
  const wrong = questionProblem(text);

  // One message for each change: waiting, the answer, a stop, or a failure. The list below is told to keep quiet.
  const { status, stopped, text: answered } = stream;
  const said = useRef(status);
  useEffect(() => {
    if (said.current === status) return;
    said.current = status;
    if (status === 'streaming') announce('Looking in the docs');
    else if (status === 'done') announce(stopped ? 'Answer stopped' : spoken(answered) || 'The answer is empty');
    else if (status === 'error') announce(failed, 'assertive');
  }, [status, stopped, answered, failed, announce]);

  useEffect(() => setContainer(dialog.current), []);
  useEffect(() => {
    if (!open) { dialog.current?.close(); return; }
    if (asked) setText(asked);
    dialog.current?.showModal();
    input.current?.focus();
  }, [open, asked]);

  function ask(question: string) {
    const words = question.trim();
    if (!words || busy) return;
    const no = questionProblem(words);
    if (no) {
      announce(no, 'assertive');
      input.current?.focus();
      return;
    }
    // The answer in the stream is about to be replaced, so it moves into its turn.
    const before = turns.map((turn, i) => (i === turns.length - 1 ? { ...turn, answer: stream.text } : turn));
    const id = newChat();
    const history = before.filter((turn) => turn.answer.trim()).slice(-2).flatMap((turn) => [
      { role: 'user', content: turn.question },
      { role: 'assistant', content: turn.answer.slice(0, MAX_TURN) },
    ]);
    // Letters outside English take several bytes each, so the older of the two may not fit, and goes.
    const request = () => JSON.stringify({ question: words, page: route, chat, history });
    while (history.length && new TextEncoder().encode(request()).length > MAX_BODY) history.splice(0, 2);
    setTurns([...before, { id, question: words, answer: '' }]);
    setText('');
    setProblem('');
    input.current?.focus();
    void stream.start(async (signal) => {
      const response = await fetch(ASK_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: request(),
        signal,
      });
      if (!response.ok) {
        // The server says why in a sentence meant for people. Anything longer is not from it.
        const why = await response.text().catch(() => '');
        setProblem(why.length <= 200 && !why.includes('<') ? why : '');
        throw new Error(`The request failed with status ${response.status}.`);
      }
      const answerId = response.headers.get('x-answer-id') ?? undefined;
      setTurns((now) => now.map((turn) => (turn.id === id ? { ...turn, answerId } : turn)));
      return response;
    });
  }

  async function rate(turn: Turn, helpful: boolean) {
    if (turn.rating === 'sending') return;
    const now = (rating: Turn['rating']) => setTurns((all) => all.map((one) => (one.id === turn.id ? { ...one, rating } : one)));
    now('sending');
    let sent = false;
    try {
      const response = await fetch(`${ASK_URL}/feedback`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: turn.answerId, helpful }),
      });
      sent = response.ok;
    } catch {
      // Not sent: the buttons stay, to try again.
    }
    now(sent ? 'sent' : 'failed');
    announce(sent ? 'Thanks for saying.' : NOT_SENT, sent ? 'polite' : 'assertive');
  }

  function startOver() {
    stream.reset();
    setTurns([]);
    setChat(newChat());
    setProblem('');
    setText('');
    input.current?.focus();
  }

  // The buttons go once a thumb is sent, and focus goes to what takes their place rather than to the page.
  const rated = last?.rating === 'sent';
  useEffect(() => {
    const at = document.activeElement;
    if (rated && (!at || at === document.body || at === dialog.current)) thanks.current?.focus();
  }, [rated]);

  const messages = turns.flatMap((turn): Message[] => {
    const answer = turn === last ? stream.text : turn.answer;
    return [
      { id: `${turn.id}-q`, role: 'user', parts: [{ type: 'text', text: turn.question }] },
      ...(answer ? [{ id: `${turn.id}-a`, role: 'assistant' as const, parts: [{ type: 'text' as const, text: answer }] }] : []),
    ];
  });

  return (
    <dialog className="palette ask" aria-labelledby="ask-title" ref={dialog} onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div>
        <div className="ask-bar">
          <h2 id="ask-title">Ask the docs</h2>
          {turns.length > 0 && <button type="button" onClick={startOver}>Start over</button>}
          <button type="button" aria-label="Close" onClick={onClose}><Icon id="close" /></button>
        </div>
        {turns.length === 0 ? (
          <div className="ask-start">
            <p>Ask how to do something with Hooklink. Answers come from this site’s pages.</p>
            {EXAMPLES.map((example) => <button key={example} type="button" onClick={() => ask(example)}>{example}</button>)}
          </div>
        ) : (
          <MessageList
            className="ask-messages"
            messages={messages}
            status={stream.status}
            announce="off"
            labels={{ list: 'Questions and answers', roles: { assistant: 'Docs assistant' }, error: failed }}
            renderText={(words, message) => (message.role === 'assistant' ? <AnswerText text={words} onLeave={onClose} /> : words)}
          />
        )}
        {busy && !stream.text && <p className="ask-wait">Looking in the docs…</p>}
        {stopped && !answered && <p className="ask-wait">Stopped before there was an answer.</p>}
        {!busy && last?.answerId && stream.status === 'done' && !stream.stopped && (
          <div className="ask-rate" role="group" aria-label="Was this answer helpful?">
            {!rated ? <>
              <span>{last.rating === 'failed' ? NOT_SENT : 'Was this helpful?'}</span>
              <button type="button" aria-disabled={last.rating === 'sending'} onClick={() => void rate(last, true)}>Yes</button>
              <button type="button" aria-disabled={last.rating === 'sending'} onClick={() => void rate(last, false)}>No</button>
            </> : <span ref={thanks} tabIndex={-1}>Thanks for saying.</span>}
          </div>
        )}
        <form onSubmit={(event: FormEvent) => { event.preventDefault(); ask(text); }}>
          <label className="sr" htmlFor="ask-input">Your question</label>
          <textarea id="ask-input" ref={input} rows={2} value={text} aria-invalid={wrong ? true : undefined} placeholder="Ask about Hooklink…"
            aria-describedby={wrong ? 'ask-wrong ask-note' : 'ask-note'} onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              ask(text);
            }} />
          {busy ? <button type="button" onClick={stream.stop}>Stop</button> : <button type="submit">Ask</button>}
        </form>
        {wrong && <p id="ask-wrong" className="ask-wrong">{wrong}</p>}
        <p id="ask-note" className="ask-note">
          Answers are written by AI and can be wrong. Questions are saved to improve the docs, and sent to Anthropic to be answered.
          Don’t include private information. <a href={import.meta.env.BASE_URL + 'privacy/'}>Privacy policy</a>
        </p>
      </div>
    </dialog>
  );
}
