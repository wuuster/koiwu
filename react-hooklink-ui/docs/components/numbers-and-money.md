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

Every prop and return value: [api.md](../api.md).
