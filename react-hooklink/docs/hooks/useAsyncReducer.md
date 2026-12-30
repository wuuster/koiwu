<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useAsyncReducer

Like `useReducer`, but `dispatch` also accepts an async function that can dispatch more actions and read the latest state. The third value is `true` while any async action is running.

```tsx
import { useAsyncReducer } from '@koiwu/react-hooklink';

type State = { name: string };
type Action = { type: 'loaded'; name: string };

const reducer = (state: State, action: Action): State => ({ ...state, name: action.name });

export function Account() {
  const [state, dispatch, pending] = useAsyncReducer(reducer, { name: '' });

  const load = () =>
    dispatch(async (dispatch) => {
      const response = await fetch('/api/me');
      const { name } = (await response.json()) as State;
      dispatch({ type: 'loaded', name });
    });

  return (
    <button onClick={load} disabled={pending}>
      {state.name || 'Load'}
    </button>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useAsyncReducer<S, A>(reducer: (state: S, action: A) => S, initialState: S | (() => S), options?: HookOptions): readonly [S, AsyncDispatch<S, A>, boolean]

interface HookOptions {
    /** A name for this value in developer tools. */
    label?: string;
}

interface AsyncDispatch<S, A> {
    <R>(action: AsyncAction<S, A, R>): Promise<R>;
    (action: A): void;
}

type AsyncAction<S, A, R = unknown> = (dispatch: AsyncDispatch<S, A>, getState: () => S) => Promise<R>
```
