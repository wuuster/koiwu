<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useIntersectionObserver

Whether an element is in view. Returns `ref`, `isIntersecting` and the latest `entry`. Options are `root`, `rootMargin` and `threshold`.

```tsx
import { useIntersectionObserver } from '@koiwu/react-hooklink';


export function LazyChart() {
  const { ref, isIntersecting } = useIntersectionObserver<HTMLDivElement>({ threshold: 0.5 });

  return <div ref={ref}>{isIntersecting ? 'Chart' : 'Waiting'}</div>;
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useIntersectionObserver<T extends Element = HTMLElement>(options?: IntersectionOptions): {
    ref: (node: T | null) => void;
    isIntersecting: boolean;
    entry: IntersectionObserverEntry | undefined;
}

interface IntersectionOptions {
    /** The scrolling box to measure against. The screen by default. */
    root?: Element | Document | null;
    rootMargin?: string;
    threshold?: number | number[];
}
```
