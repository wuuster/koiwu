<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useWindowSize

The size of the window. Returns `width` and `height`.

```tsx
import { useWindowSize } from '@koiwu/react-hooklink';


export function Layout() {
  const { width } = useWindowSize();

  return <p>{width < 600 ? 'Narrow' : 'Wide'}</p>;
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useWindowSize(): Size

interface Size {
    width: number;
    height: number;
}
```
