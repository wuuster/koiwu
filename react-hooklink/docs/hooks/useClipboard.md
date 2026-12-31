<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useClipboard

Copies text. Returns `copy`, `copied` (true for two seconds by default) and `error`, which describe the latest copy. Browsers allow this only on secure pages, usually in response to a click.

```tsx
import { useClipboard } from '@koiwu/react-hooklink';


export function CopyLink({ url }: { url: string }) {
  const { copy, copied } = useClipboard();

  return <button onClick={() => copy(url)}>{copied ? 'Copied' : 'Copy link'}</button>;
}
```

Every prop and return value: [api.md](../api.md).
