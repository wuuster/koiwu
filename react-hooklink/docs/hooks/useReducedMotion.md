<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useReducedMotion

`true` when the user has asked their system for less motion (`prefers-reduced-motion: reduce`). On the server it returns its argument, which is `true` by default: the page starts calm, and a visitor with no preference sees motion begin once it loads.

```tsx
import { useReducedMotion } from '@koiwu/react-hooklink';

export function Welcome() {
  const reduced = useReducedMotion();

  return <h1 className={reduced ? 'title' : 'title slide-in'}>Welcome back</h1>;
}
```

Read [Accessibility hooks](../accessibility.md#accessibility) first: it holds what every hook in this group shares.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useReducedMotion(serverValue?: boolean): boolean
```
