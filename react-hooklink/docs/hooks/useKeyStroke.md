<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useKeyStroke

Calls a function when a key or combination is pressed, such as `'esc'`, `'ctrl+k'` or `['mod+s', '?']`. `mod` means Ctrl or Cmd. Options are `target`, `preventDefault` and `ignoreInputs`.

```tsx
import { useBoolean, useKeyStroke } from '@koiwu/react-hooklink';

export function Editor() {
  const help = useBoolean();
  useKeyStroke('mod+s', () => console.log('save'), { preventDefault: true });
  useKeyStroke('?', help.setTrue, { ignoreInputs: true });
  useKeyStroke('esc', help.setFalse);

  return help.value ? <p>Ctrl/Cmd+S saves.</p> : <textarea />;
}
```

Every prop and return value: [api.md](../api.md).
