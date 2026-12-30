<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useStreamAnnouncer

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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useStreamAnnouncer(text: string, { status, mode, doneMessage, errorMessage, fromStart, container }: StreamAnnouncerOptions): void

interface StreamAnnouncerOptions {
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

type StreamStatus = 'idle' | 'streaming' | 'done' | 'error'
```
