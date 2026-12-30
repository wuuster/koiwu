<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useStickToBottom

## useStickToBottom

Keeps a scrolling element at its end while content grows, until the person scrolls up to read.

```tsx
import { useStickToBottom } from '@koiwu/react-hooklink-ai';

export function Log({ lines }: { lines: string[] }) {
  const { ref, atBottom, scrollToBottom } = useStickToBottom();

  return (
    <>
      <div ref={ref} role="region" aria-label="Log" tabIndex={0} style={{ height: 200, overflowY: 'auto' }}>
        {lines.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
      {!atBottom && (
        <button type="button" onClick={scrollToBottom}>
          Jump to latest
        </button>
      )}
    </>
  );
}
```

- Give the element a height and `overflow: auto`, and `tabIndex={0}` so the keyboard can scroll it.
- It never animates, so nothing moves on its own.
- `threshold` (24) is how close to the end, in pixels, still counts as there.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useStickToBottom({ threshold }?: StickToBottomOptions): UseStickToBottom

interface StickToBottomOptions {
    /** How close to the end, in pixels, still counts as returning to it when scrolling down. */
    threshold?: number;
}

interface UseStickToBottom {
    /** Put this on the element that scrolls. */
    ref: (node: HTMLElement | null) => void;
    /** False once the person has scrolled away from the end: offer them a way back. */
    atBottom: boolean;
    scrollToBottom: () => void;
}
```
