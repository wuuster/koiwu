<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useObjectState

State for a plain object. Updates are merged in, one level deep. Returns `[state, update, reset]`.

```tsx
import { useObjectState } from '@koiwu/react-hooklink';

export function Profile() {
  const [user, updateUser, resetUser] = useObjectState({ name: '', age: 0 });

  return (
    <>
      <input value={user.name} onChange={(e) => updateUser({ name: e.target.value })} />
      <button onClick={() => updateUser((u) => ({ age: u.age + 1 }))}>Age: {user.age}</button>
      <button onClick={resetUser}>Reset</button>
    </>
  );
}
```

Every prop and return value: [api.md](../api.md).
