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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function Slider<T extends object>(props: SliderProps<T>): react.ReactNode

type SliderProps<T extends object> = FieldChrome & Binding<T> & Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size' | 'value' | 'defaultValue' | 'min' | 'max' | 'step'> & {
    /** The number, for use without a form. */
    value?: number;
    defaultValue?: number;
    onValueChange?: (value: number) => void;
    /** Default 0. */
    min?: number;
    /** Default 100. */
    max?: number;
    /** Default 1. */
    step?: number;
    /** How the number reads, aloud and on screen: `(n) => `${n}%``. */
    formatValue?: (value: number) => string;
    /** Show the number beside the slider. Default `true`. */
    showValue?: boolean;
    classNames?: ClassNames<SliderPart>;
}

interface FieldChrome {
    label: ReactNode;
    hint?: ReactNode;
    /** The message to show. With a `form`, the form's own message for the field is used instead. */
    error?: ReactNode;
    className?: string;
}

type Binding<T extends object> = {
    form: Form<T>;
    name: Path<T>;
} | {
    form?: undefined;
    name?: string;
}

type ClassNames<Part extends string> = Partial<Record<Part, string>>

type SliderPart = FieldPart | 'input' | 'slider' | 'output'
```
