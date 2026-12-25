import { useEffect, useRef } from 'react';
import { useAnnouncer } from '@koiwu/react-hooklink';

export type StreamStatus = 'idle' | 'streaming' | 'done' | 'error';

export interface StreamAnnouncerOptions {
  status: StreamStatus;
  /** `'sentence'` speaks each sentence as it is completed; `'end'` speaks the whole answer once, when it is done. */
  mode?: 'sentence' | 'end';
  /** Said after the last sentence in `'sentence'` mode. An empty string says nothing. */
  doneMessage?: string;
  /** Said once, assertively, when the status becomes `'error'`. */
  errorMessage?: string;
  /** Speak text that is already `'done'` when it first appears, such as a sentence that arrived in one update with what follows it. */
  fromStart?: boolean;
  /** Passed to `useAnnouncer`: needed inside a modal. */
  container?: HTMLElement | null;
}

// The end of the last whole sentence: punctuation followed by space, CJK punctuation, or a new line.
const SENTENCE_END = /[.!?…](?=\s)|[。！？]|\n/g;
const lastSentenceEnd = (text: string) => {
  let end = 0;
  for (const match of text.matchAll(SENTENCE_END)) end = match.index + match[0].length;
  return end;
};

/**
 * Tells screen readers about text that arrives in pieces, such as a model's answer, without reading it
 * token by token. Show the text in an ordinary element with no `aria-live`; this does the speaking.
 *
 * Only an answer seen streaming is spoken, so one that is already finished when it mounts stays quiet.
 *
 * @see node_modules/@koiwu/react-hooklink-ai/docs/use-stream-announcer.md
 */
export function useStreamAnnouncer(
  text: string,
  { status, mode = 'sentence', doneMessage = 'Answer finished', errorMessage = 'The answer failed', fromStart = false, container }: StreamAnnouncerOptions,
): void {
  const announce = useAnnouncer({ container });
  const heard = useRef('');
  const streaming = useRef(false);
  const fresh = useRef(true);

  useEffect(() => {
    if (fresh.current && fromStart && status === 'done') streaming.current = true;
    fresh.current = false;
    if (status === 'streaming') {
      // A new answer, or the same one asked for again: start from its beginning.
      if (!streaming.current || !text.startsWith(heard.current)) heard.current = '';
      streaming.current = true;
      if (mode !== 'sentence') return;
      const end = lastSentenceEnd(text);
      if (end <= heard.current.length) return;
      const next = text.slice(heard.current.length, end).trim();
      heard.current = text.slice(0, end);
      if (next) announce(next);
      return;
    }
    if (!streaming.current) return;
    streaming.current = false;
    // What has not been said. If the text was edited rather than extended, start again at the sentence
    // that changed, not at the beginning.
    let same = 0;
    while (same < heard.current.length && heard.current[same] === text[same]) same++;
    const from = same === heard.current.length ? same : lastSentenceEnd(text.slice(0, same));
    const rest = text.slice(from).trim();
    if (status === 'done') {
      if (rest) announce(rest);
      if (mode === 'sentence' && doneMessage) announce(doneMessage);
    } else if (status === 'error' && errorMessage) announce(errorMessage, 'assertive');
  }, [text, status, mode, doneMessage, errorMessage, fromStart, announce]);
}
