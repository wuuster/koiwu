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

Every prop and return value: [api.md](../api.md).
