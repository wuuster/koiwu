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

Every prop and return value: [api.md](api.md).
