<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# createSelectableContext

A context whose consumers re-render only when the part they select changes. Give the provider a new value instead of mutating the old one. If your selector builds a new object or array, pass a second function that says when two results are equal.

A consumer still re-renders when its parent does, so wrap it in `memo` or pass it to the provider as `children`.

React can pause a transition partway. If the value is changing, it then redoes the whole update without pausing, so that every component sees the same data, as happens with Redux and Zustand. So:

- A value built while rendering, such as `value={{ user, count }}`, is new every time. Build it with `useMemo`, so that transitions which do not change it can still pause.
- Write selectors that cope with data that is not there yet, such as `state.people[id]?.name`. One that throws here can make React log an error and recover by putting the waiting update on screen at once, loading fallbacks included.

```tsx
import { memo, useState } from 'react';
import { createSelectableContext } from '@koiwu/react-hooklink';

interface State {
  user: string;
  count: number;
}

const [StoreProvider, useStore] = createSelectableContext<State>('Store');

// Re-renders when `user` changes, not when `count` does.
const UserName = memo(function UserName() {
  return <p>{useStore((state) => state.user)}</p>;
});

export function App() {
  const [state, setState] = useState<State>({ user: 'Koi', count: 0 });

  return (
    <StoreProvider value={state}>
      <button onClick={() => setState({ ...state, count: state.count + 1 })}>{state.count}</button>
      <UserName />
    </StoreProvider>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function createSelectableContext<T>(name: string): readonly [(props: ContextProviderProps<T>) => ReactElement, UseContextSelector<T>]

interface ContextProviderProps<T> {
    value: T;
    children?: ReactNode;
}

type UseContextSelector<T> = <R>(selector: (value: T) => R, isEqual?: (previous: R, next: R) => boolean) => R
```
