<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useOnlineStatus

Whether the browser believes it is online. `true` can still mean the network leads nowhere.

```tsx
import { useOnlineStatus } from '@koiwu/react-hooklink';


export function Offline() {
  return useOnlineStatus() ? null : <p>You are offline.</p>;
}
```

Every prop and return value: [api.md](../api.md).
