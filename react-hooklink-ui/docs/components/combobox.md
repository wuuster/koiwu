<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Combobox

A text input with a list of options that narrows as the person types, following the
[ARIA combobox pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/): the input has `role="combobox"` and
controls a `role="listbox"`; Down and Up open the list and move through it (skipping disabled options, and
wrapping); Enter chooses the active option **without submitting the form**; Escape closes the list. The number of
results is announced through a polite live region, and so is "No results".

The value is the chosen option's `value`. When the field is left, text that is exactly an option's label counts
as choosing it, and any other text goes back to the chosen option, unless `allowCustom` is set, in which case the
text itself is the value.

```tsx
import { useState } from 'react';
import { Combobox, type ComboboxOption } from '@koiwu/react-hooklink-ui/forms';

const countries: ComboboxOption[] = [
  { value: 'fr', label: 'France' },
  { value: 'de', label: 'Germany' },
  { value: 'jp', label: 'Japan' },
];

export function Country() {
  const [country, setCountry] = useState('');
  return <Combobox label="Country" options={countries} value={country} onValueChange={setCountry} />;
}

// Options from a server: show whatever it returned, and tell it what was typed.
export function Remote({ search }: { search: (text: string) => Promise<ComboboxOption[]> }) {
  const [options, setOptions] = useState<ComboboxOption[]>([]);
  return <Combobox label="City" options={options} filter={false} onInputChange={(text) => void search(text).then(setOptions)} />;
}
```

At most `limit` options (default 100) are drawn, so a long list stays fast; narrow it with the text, or fetch it.
Not included: choosing several options, option groups, and a list that scrolls a virtual window. The list opens
below the field and is not repositioned when there is no room.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function Combobox<T extends object>(props: ComboboxProps<T>): react.ReactNode

type ComboboxProps<T extends object> = FieldChrome & Binding<T> & Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size' | 'value' | 'defaultValue' | 'onChange' | 'role' | 'list'> & {
    options: readonly ComboboxOption[];
    /** The chosen option's `value`, for use without a form. `''` is nothing chosen. */
    value?: string;
    defaultValue?: string;
    onValueChange?: (value: string) => void;
    /** Called as the person types. To load options from a server, set options from it and pass `filter={false}`. */
    onInputChange?: (text: string) => void;
    /** Which options match the text. Default: the label contains it, ignoring case. `false` shows all of `options`. */
    filter?: false | ((option: ComboboxOption, text: string) => boolean);
    /** Accept text that is not an option. The value is then the text itself. Default `false`. */
    allowCustom?: boolean;
    /** The most options shown at once. Default 100. */
    limit?: number;
    /** Shown, and announced, when nothing matches. Default: "No results". */
    emptyLabel?: string;
    /** Announced when the list changes. Default: "5 results". */
    resultsLabel?: (count: number) => string;
    classNames?: ClassNames<ComboboxPart>;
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

interface ComboboxOption {
    value: string;
    /** What is shown, and what typing is matched against. */
    label: string;
    disabled?: boolean;
}

type ClassNames<Part extends string> = Partial<Record<Part, string>>

type ComboboxPart = FieldPart | 'input' | 'combobox' | 'popup' | 'listbox' | 'option' | 'empty' | 'status'
```
