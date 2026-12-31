<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useMediaQuery

Whether a CSS media query matches. The optional second argument is the answer to use during server rendering.

```tsx
import { useMediaQuery } from '@koiwu/react-hooklink';

export function Layout() {
  const wide = useMediaQuery('(min-width: 768px)');
  const dark = useMediaQuery('(prefers-color-scheme: dark)');

  return (
    <p>
      {wide ? 'Wide' : 'Narrow'} screen, {dark ? 'dark' : 'light'} theme
    </p>
  );
}
```

Every prop and return value: [api.md](../api.md).
