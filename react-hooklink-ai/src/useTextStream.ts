import { useCallback, useEffect, useRef, useState } from 'react';
import type { StreamStatus } from './useStreamAnnouncer';

/** What your request may return: a `fetch` response, a byte or text stream, or anything you can `for await`. */
export type TextSource = Response | ReadableStream<Uint8Array | string> | AsyncIterable<Uint8Array | string>;

export interface UseTextStream {
  text: string;
  status: StreamStatus;
  error: Error | null;
  /** True when `stop` ended the answer before the source did. */
  stopped: boolean;
  /** Reads a new answer, ending the one before. */
  start: (request: (signal: AbortSignal) => TextSource | Promise<TextSource>) => Promise<void>;
  /** Aborts the request and keeps the text that has arrived. */
  stop: () => void;
  reset: () => void;
}

export interface TextStreamOptions {
  /** The most often the text is updated, in milliseconds, however fast pieces arrive. */
  throttleMs?: number;
}

type State = Pick<UseTextStream, 'text' | 'status' | 'error' | 'stopped'>;
const IDLE: State = { text: '', status: 'idle', error: null, stopped: false };

async function* pieces(source: TextSource, signal: AbortSignal): AsyncGenerator<Uint8Array | string> {
  let stream: unknown = source;
  if (typeof Response !== 'undefined' && source instanceof Response) {
    if (!source.ok) throw new Error(`The request failed with status ${source.status}.`);
    stream = source.body;
    if (!stream) return;
  }
  if (typeof (stream as ReadableStream).getReader !== 'function') {
    yield* stream as AsyncIterable<Uint8Array | string>;
    return;
  }
  const reader = (stream as ReadableStream<Uint8Array | string>).getReader();
  const cancel = () => void reader.cancel().catch(() => {});
  signal.addEventListener('abort', cancel);
  // Stopped while the request was still out: no abort event is coming.
  if (signal.aborted) cancel();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      yield value;
    }
  } finally {
    signal.removeEventListener('abort', cancel);
    cancel();
    reader.releaseLock();
  }
}

/**
 * Reads a plain text stream into state, such as a model's answer: characters split between chunks are
 * joined, renders are throttled, and `stop` aborts the request.
 *
 * It reads text, not a protocol: if your server sends events or JSON lines, decode them first.
 *
 * @see node_modules/@koiwu/react-hooklink-ai/docs/use-text-stream.md
 */
export function useTextStream({ throttleMs = 50 }: TextStreamOptions = {}): UseTextStream {
  const [state, setState] = useState<State>(IDLE);
  const running = useRef<{ controller: AbortController; flush: () => string } | null>(null);
  const wait = useRef(throttleMs);
  useEffect(() => {
    wait.current = throttleMs;
  });
  useEffect(() => () => running.current?.controller.abort(), []);

  const stop = useCallback(() => {
    const current = running.current;
    if (!current) return;
    running.current = null;
    const text = current.flush();
    current.controller.abort();
    setState({ text, status: 'done', error: null, stopped: true });
  }, []);

  const reset = useCallback(() => {
    running.current?.controller.abort();
    running.current = null;
    setState(IDLE);
  }, []);

  const start = useCallback(async (request: (signal: AbortSignal) => TextSource | Promise<TextSource>) => {
    running.current?.controller.abort();
    const controller = new AbortController();
    const { signal } = controller;
    let text = '';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      clearTimeout(timer);
      timer = undefined;
      return text;
    };
    const current = { controller, flush };
    running.current = current;
    signal.addEventListener('abort', () => clearTimeout(timer));
    setState({ ...IDLE, status: 'streaming' });
    const decoder = new TextDecoder();
    try {
      for await (const piece of pieces(await request(signal), signal)) {
        if (signal.aborted) return;
        text += typeof piece === 'string' ? piece : decoder.decode(piece, { stream: true });
        timer ??= setTimeout(() => {
          timer = undefined;
          if (!signal.aborted) setState({ ...IDLE, text, status: 'streaming' });
        }, wait.current);
      }
      if (signal.aborted) return;
      text += decoder.decode();
      flush();
      setState({ ...IDLE, text, status: 'done' });
    } catch (error) {
      if (signal.aborted) return;
      flush();
      setState({ text, status: 'error', error: error instanceof Error ? error : new Error(String(error)), stopped: false });
    } finally {
      if (running.current === current) running.current = null;
    }
  }, []);

  return { ...state, start, stop, reset };
}
