Create `src/PriceForm.tsx` that exports `PriceForm({ onSubmit }: { onSubmit: (values: { name: string; price: string }) => void })`.

It has a "Product name" text field, a "Price" field for an amount in US dollars that shows the currency symbol, and a "Save" submit button. The price must be kept and sent as an exact decimal string with two places, such as `"12.50"`, never as a floating-point number: typing `12.5` and leaving the field sends `"12.50"`. Use the HookLink UI components, styled with the package's stylesheet.

HookLink is installed: `@koiwu/react-hooklink` (hooks) and `@koiwu/react-hooklink-ui` (components). Use them where they have what you need.
