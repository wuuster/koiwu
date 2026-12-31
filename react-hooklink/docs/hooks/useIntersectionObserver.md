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

Every prop and return value: [api.md](../api.md).
