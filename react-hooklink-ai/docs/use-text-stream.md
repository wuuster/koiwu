<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useTextStream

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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useTextStream({ throttleMs }?: TextStreamOptions): UseTextStream

interface TextStreamOptions {
    /** The most often the text is updated, in milliseconds, however fast pieces arrive. */
    throttleMs?: number;
}

interface UseTextStream {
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

type StreamStatus = 'idle' | 'streaming' | 'done' | 'error'

type TextSource = Response | ReadableStream<Uint8Array | string> | AsyncIterable<Uint8Array | string>
```
