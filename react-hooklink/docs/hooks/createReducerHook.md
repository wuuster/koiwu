<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# createReducerHook

Builds a reducer hook from plain functions, with typed actions. Each function takes the state first; anything after it becomes the action's arguments. Call it outside your components.

```tsx
import { createReducerHook } from '@koiwu/react-hooklink';

const useCounter = createReducerHook(0, {
  add: (count, amount: number) => count + amount,
  reset: () => 0,
});

export function Counter() {
  const [count, actions] = useCounter();

  return (
    <>
      <button onClick={() => actions.add(5)}>{count}</button>
      <button onClick={actions.reset}>Reset</button>
    </>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function createReducerHook<S, H extends Handlers<S>>(initialState: S, handlers: H): (startWith?: S, options?: HookOptions) => readonly [S, ReducerActions<H>]

interface HookOptions {
    /** A name for this value in developer tools. */
    label?: string;
}

type ReducerActions<H> = {
    [K in keyof H]: H[K] extends (state: never, ...args: infer Args) => unknown ? (...args: Args) => void : never;
}
```
