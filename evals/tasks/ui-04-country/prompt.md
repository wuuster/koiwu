Create `src/CountryPicker.tsx` that exports `CountryPicker({ onChange }: { onChange: (code: string) => void })`.

It is a "Country" field the person can type into to narrow a list of countries and choose one, with the mouse or the keyboard (arrow keys and Enter), following the ARIA combobox pattern. The countries are France (`fr`), Germany (`de`), Japan (`jp`), Kenya (`ke`) and Peru (`pe`). Choosing one calls `onChange` with its code. Use the Hooklink UI components, styled with the package's stylesheet.

Hooklink is installed: `@koiwu/react-hooklink` (hooks) and `@koiwu/react-hooklink-ui` (components). Use them where they have what you need.
