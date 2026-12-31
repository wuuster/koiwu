<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Slider

A native `<input type="range">` with a visible number beside it (`showValue`, on by default; `formatValue`
changes how it reads, and sets `aria-valuetext` so a screen reader says "40 percent" rather than "40"). It keeps
the browser's keyboard support: arrows, Home, End, Page Up and Page Down. In a right-to-left page the track is
mirrored in every browser, but Chromium and Firefox also turn the Left and Right arrows round, and WebKit does
not. The control is native, so it follows its browser. Up and Down are the same everywhere.

```tsx
import { Slider } from '@koiwu/react-hooklink-ui/forms';

export function Volume() {
  return <Slider label="Volume" defaultValue={40} formatValue={(n) => `${n} percent`} />;
}
```

Every prop and return value: [api.md](../api.md).
