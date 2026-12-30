<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# useFocusVisible

Whether the browser would show a focus indicator on an element right now, for what CSS `:focus-visible` cannot do, such as showing a hint or drawing your own ring. Put the returned `ref` on the element. It reads the browser's own answer when the element gains focus and when a key is pressed, so a click on a button gives `false`, a text field `true`, and a key press while the button has focus `true`. If the browser cannot evaluate `:focus-visible`, it returns `true`. Only the element itself counts, not what is inside it.

```tsx
import { useFocusVisible } from '@koiwu/react-hooklink';

export function Save() {
  const { ref, focusVisible } = useFocusVisible<HTMLButtonElement>();

  return <button ref={ref}>{focusVisible ? 'Save (press Enter)' : 'Save'}</button>;
}
```

These hooks are designed toward WCAG 2.2 AA, and are not certified against it. Their tests run in jsdom on React 18 and 19, and in Chromium, Firefox and WebKit, where each test page is also scanned with axe-core. Automated checks find only some problems, so test your own pages with a keyboard and a screen reader.

Read [Accessibility hooks](../accessibility.md#accessibility) first: it holds what every hook in this group shares.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useFocusVisible<T extends HTMLElement = HTMLElement>(): {
    ref: (node: T | null) => void;
    focusVisible: boolean;
}
```
