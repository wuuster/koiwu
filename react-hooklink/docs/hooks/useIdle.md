<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useIdle

`true` once the user has done nothing for the given time (one minute by default).

```tsx
import { useIdle } from '@koiwu/react-hooklink';


export function Status() {
  const away = useIdle(5 * 60_000);

  return <p>{away ? 'Away' : 'Here'}</p>;
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useIdle(timeout?: number): boolean
```
