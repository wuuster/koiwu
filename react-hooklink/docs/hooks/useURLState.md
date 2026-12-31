<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useURLState

State kept in a query parameter such as `?tab=billing`, so it can be shared as a link. Returns `[value, setValue, remove]`. Values are strings. Pass `{ push: true }` to make each change a history entry. Changes a router makes itself show up on its next render.

```tsx
import { useURLState } from '@koiwu/react-hooklink';


export function Tabs() {
  const [tab, setTab] = useURLState('tab', 'profile');

  return <button onClick={() => setTab('billing')}>{tab}</button>;
}
```

Every prop and return value: [api.md](../api.md).
