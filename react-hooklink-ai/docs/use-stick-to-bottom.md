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

Every prop and return value: [api.md](api.md).
