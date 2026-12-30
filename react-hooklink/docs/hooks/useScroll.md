<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useScroll

The scroll position of the page, or of an element. Updates at most every 100 ms; change that with the second argument.

```tsx
import { useElement, useScroll } from '@koiwu/react-hooklink';

export function ScrollInfo() {
  const page = useScroll();
  const [panel, panelRef] = useElement<HTMLDivElement>();
  const inside = useScroll(panel);

  return (
    <>
      <p>
        Page: {page.y}px. Panel: {inside.y}px.
      </p>
      <div ref={panelRef} style={{ height: 100, overflow: 'auto' }}>
        <div style={{ height: 500 }} />
      </div>
    </>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useScroll(target?: Element | null, throttleMs?: number): ScrollPosition

interface ScrollPosition {
    x: number;
    y: number;
}
```
