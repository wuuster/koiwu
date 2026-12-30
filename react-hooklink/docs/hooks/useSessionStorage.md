<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useSessionStorage

Like `useLocalStorage`, but the value lasts only as long as the browser tab.

```tsx
import { useSessionStorage } from '@koiwu/react-hooklink';


export function Wizard() {
  const [step, setStep] = useSessionStorage('step', 1);

  return <button onClick={() => setStep((current) => current + 1)}>Step {step}</button>;
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useSessionStorage<T>(key: string, initialValue: T): StoredState<T>

type StoredState<T> = readonly [T, (action: SetStateAction<T>) => void, () => void]
```
