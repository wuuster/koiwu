<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useElementSize

The size of an element, border included. Returns `ref`, `width` and `height`.

```tsx
import { useElementSize } from '@koiwu/react-hooklink';


export function Panel() {
  const { ref, width, height } = useElementSize<HTMLDivElement>();

  return (
    <div ref={ref}>
      {width} × {height}
    </div>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useElementSize<T extends Element = HTMLElement>(): Size & {
    ref: (node: T | null) => void;
}

interface Size {
    width: number;
    height: number;
}
```
