<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# usePageVisibility

`false` while the tab is hidden, for example to pause work.

```tsx
import { usePageVisibility, useInterval } from '@koiwu/react-hooklink';


export function Refresh({ load }: { load: () => void }) {
  useInterval(load, usePageVisibility() ? 5000 : null);

  return null;
}
```

Every prop and return value: [api.md](../api.md).
