<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useStateMachine

State that changes only along the transitions you list. Returns `state`, `send`, `can` and `reset`. An event the current state does not handle is ignored. The definition is read once; if you declare it outside the component, add `as const`.

```tsx
import { useStateMachine } from '@koiwu/react-hooklink';


export function Upload() {
  const upload = useStateMachine({
    initial: 'idle',
    states: {
      idle: { start: 'sending' },
      sending: { finish: 'done', fail: 'idle' },
      done: {},
    },
  });

  return (
    <button disabled={!upload.can('start')} onClick={() => upload.send('start')}>
      {upload.state}
    </button>
  );
}
```

Every prop and return value: [api.md](../api.md).
