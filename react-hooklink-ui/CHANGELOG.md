# Changelog

## Unreleased (0.1.0)

The first version. 24 components for `@koiwu/react-hooklink` 1.2, with a stylesheet in `@layer hooklink`:

- **Text and numbers:** `TextField`, `PasswordField`, `TextArea`, `SearchField`, `NumberField`, `CurrencyField`
  (the amount is a decimal string), `DateField` (the value is the browser's text, not a `Date`).
- **Choices:** `Select`, `Combobox`, `Checkbox`, `CheckboxGroup`, `RadioGroup`, `Switch`, `StateSwitch` (2 to 7 states),
  `Slider`.
- **Files:** `FileDrop`, with a button beside the drop area.
- **Form chrome:** `SubmitButton`, `ErrorSummary`, `Field`.
- **Display and navigation:** `Steps`, `ProgressBar`, `Pagination`, `Skeleton`, `Tooltip`.

Known differences between browsers, left as the browser has them: in a right-to-left page, Chromium and Firefox turn the
Left and Right arrow keys round on a `Slider` and WebKit does not.
