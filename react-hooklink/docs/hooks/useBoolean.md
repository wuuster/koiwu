<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useBoolean

A true/false value. Returns `value`, `setValue`, `setTrue`, `setFalse` and `toggle`.

```tsx
import { useBoolean } from '@koiwu/react-hooklink';

export function Details() {
  const open = useBoolean();

  return (
    <>
      <button onClick={open.toggle}>Details</button>
      {open.value && <p>Here they are.</p>}
    </>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useBoolean(initialValue?: boolean | (() => boolean), options?: HookOptions): {
    value: boolean;
    setValue: react.Dispatch<react.SetStateAction<boolean>>;
    setTrue: () => void;
    setFalse: () => void;
    toggle: () => void;
}

interface HookOptions {
    /** A name for this value in developer tools. */
    label?: string;
}
```
