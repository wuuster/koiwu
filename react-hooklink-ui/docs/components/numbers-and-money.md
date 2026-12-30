<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Numbers and money

`NumberField` is a text input with `role="spinbutton"`, not `type="number"`: the browser's number input differs
between engines in what it accepts and what it reports while the text is incomplete, and the mouse wheel can change
its value. This one keeps what is typed, accepts only characters that can make a number, steps with the arrow keys (Page Up and Page Down
step ten at a time), and brings the value into `min` and `max` when the field is left.

`CurrencyField` holds the amount as a **decimal string** such as `"12.50"`, never as a floating-point number, so
no cent is lost to rounding. It shows the currency's symbol on the correct side, sets the decimal places from the
currency (`JPY` has none), and writes the places in when the field is left. Use a decimal library, or send the
string to your server as it is.

A whole amount can be pasted or filled in with the currency's symbol or code and the locale's thousands separators:
`$1,234.50` becomes `"1234.50"`. Set `decimalSeparator` to match the `locale` (`,` for `de-DE`). Text that could mean
something else, such as `12,50` where the decimal mark is a point, is refused and never read as another amount. Where the
`locale` groups with the mark given as `decimalSeparator`, anything put in at once that has that mark, such as
`1.234`, is refused too; typing is as before.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { CurrencyField, NumberField } from '@koiwu/react-hooklink-ui/forms';

export function Order() {
  const form = useForm({ initialValues: { quantity: 1, price: '12.50' } });
  return (
    <>
      <NumberField form={form} name="quantity" label="Quantity" min={1} max={99} />
      <CurrencyField form={form} name="price" label="Price" currency="EUR" locale="fr-FR" decimalSeparator="," />
    </>
  );
}
```

Without a form: `value` (`number | null`, where `null` is empty) and `onValueChange` for `NumberField`; `value` and
`onValueChange` with strings for `CurrencyField`.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function CurrencyField<T extends object>(props: CurrencyFieldProps<T>): react.ReactNode

function normalizeDecimal(text: string, digits: number, allowNegative?: boolean): string

function NumberField<T extends object>(props: NumberFieldProps<T>): react.ReactNode

type CurrencyFieldProps<T extends object> = FieldChrome & Binding<T> & Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size' | 'value' | 'defaultValue' | 'onChange'> & {
    /** The amount as a decimal string such as `"12.50"`, for use without a form. */
    value?: string;
    defaultValue?: string;
    onValueChange?: (value: string) => void;
    /** An ISO 4217 code such as `"USD"`. It shows the currency's symbol and sets the number of decimal places. */
    currency?: string;
    /** Language for the symbol. Default `'en-US'`. */
    locale?: string;
    /** Decimal places, when you want something other than the currency's own. */
    digits?: number;
    /** Allow amounts below zero. Default `false`. */
    allowNegative?: boolean;
    decimalSeparator?: Separator;
    classNames?: ClassNames<CurrencyFieldPart>;
}

type NumberFieldProps<T extends object> = FieldChrome & Binding<T> & Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max' | 'step'> & {
    /** The number, for use without a form. `null` is an empty field. */
    value?: number | null;
    defaultValue?: number;
    /** Called with the number, or `undefined` when the field is emptied or holds no number yet. */
    onValueChange?: (value: number | undefined) => void;
    min?: number;
    max?: number;
    /** What the arrow keys add. Default 1; Page Up and Page Down add ten times as much. */
    step?: number;
    /** Which mark separates the decimals in what is typed and shown. Default `'.'`. */
    decimalSeparator?: Separator;
    classNames?: ClassNames<NumberFieldPart>;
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

type CurrencyFieldPart = FieldPart | 'input' | 'currency'

type NumberFieldPart = FieldPart | 'input'
```
