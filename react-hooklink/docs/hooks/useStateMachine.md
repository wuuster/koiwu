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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useStateMachine<const T extends States<T>>(definition: {
    readonly initial: keyof T & string;
    readonly states: T;
}, options?: HookOptions): StateMachine<T>

interface HookOptions {
    /** A name for this value in developer tools. */
    label?: string;
}

interface StateMachine<T> {
    state: keyof T & string;
    /** Moves on, if the current state handles `event`. Otherwise does nothing. */
    send: (event: EventName<T>) => void;
    /** Whether the current state handles `event`. */
    can: (event: EventName<T>) => boolean;
    /** Returns to the initial state. */
    reset: () => void;
}
```
