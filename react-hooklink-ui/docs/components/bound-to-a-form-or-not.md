<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Bound to a form, or not

```tsx
import { useState } from 'react';
import { Switch, TextField } from '@koiwu/react-hooklink-ui/forms';

export function Unbound() {
  const [name, setName] = useState('');
  return (
    <>
      <TextField label="Name" value={name} onChange={(event) => setName(event.target.value)} />
      <Switch label="Notifications" defaultChecked />
    </>
  );
}
```

Your own `onChange`, `onBlur` and other handlers keep working when a component is bound: yours run after the
form's. Typing in one bound field renders only that field.
