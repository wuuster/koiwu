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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useKeyStroke(keys: string | readonly string[], handler: (event: KeyboardEvent) => void, { target, preventDefault, ignoreInputs }?: KeyStrokeOptions): void

interface KeyStrokeOptions {
    /** Where to listen. Defaults to `window`; `null` turns the shortcut off. */
    target?: EventTarget | null;
    /** Stop the browser's own action, such as Ctrl+S opening "Save page". */
    preventDefault?: boolean;
    /** Do nothing while the user is typing in a text field. */
    ignoreInputs?: boolean;
}
```
