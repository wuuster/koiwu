<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# createStrictContext

A context whose hook throws a clear error when the provider is missing. Returns `[Provider, useValue]`.

```tsx
import { createStrictContext } from '@koiwu/react-hooklink';

const [ThemeProvider, useTheme] = createStrictContext<'light' | 'dark'>('Theme');

function Label() {
  return <p>Theme: {useTheme()}</p>;
}

export function App() {
  return (
    <ThemeProvider value="dark">
      <Label />
    </ThemeProvider>
  );
}
```

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function createStrictContext<T>(name: string): readonly [(props: ContextProviderProps<T>) => ReactElement, () => T]

interface ContextProviderProps<T> {
    value: T;
    children?: ReactNode;
}
```
