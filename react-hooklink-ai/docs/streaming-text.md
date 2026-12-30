<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# StreamingText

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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function StreamingText({ text, status, announce, render, className, ...options }: StreamingTextProps): react.JSX.Element

interface StreamingTextProps extends Omit<StreamAnnouncerOptions, 'mode'> {
    text: string;
    /** How screen readers hear it: by sentence, once at the end, or `'off'` when something else announces it. */
    announce?: 'sentence' | 'end' | 'off';
    /** Draws the text your way, such as from Markdown. Plain text by default, never markup from the model. */
    render?: (text: string) => ReactNode;
    className?: string;
}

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
```
