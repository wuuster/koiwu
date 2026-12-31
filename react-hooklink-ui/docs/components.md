<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Form components

## Components

| Component | What it is | Value |
|---|---|---|
| `TextField` | Text, email, tel or url input | `string` |
| `PasswordField` | Password input with a show/hide button | `string` |
| `TextArea` | Multi-line text | `string` |
| `SearchField` | Search input with a clear button; Escape clears, Enter searches | `string` |
| `NumberField` | A number typed as text, with arrow-key stepping, `min`, `max` and `step` | `number \| undefined` |
| `CurrencyField` | An amount with the currency's symbol, as a decimal string | `string` |
| `DateField` | The browser's own date, time, month or week picker | `string` |
| `Select` | Native `<select>`, with an optional placeholder | `string` |
| `Combobox` | Type to narrow a list of options, and choose one | `string` |
| `Checkbox` | One checkbox, can be indeterminate | `boolean` |
| `Switch` | On/off, `role="switch"` | `boolean` |
| `RadioGroup` | One of several, as a labelled group of radio buttons | `string` |
| `CheckboxGroup` | Several of several | `string[]` |
| `StateSwitch` | A switch with 2 to 7 states | `string` |
| `Slider` | A native range, with the number shown beside it | `number` |
| `FileDrop` | Choose files with a button, or drop them; lists them, with a button to remove each | `File[]` |
| `SubmitButton` | Submit, busy while submitting | |
| `ErrorSummary` | Lists what needs fixing, with links to the fields | |
| `Steps` | Where someone is in a process; completed steps can be buttons | |
| `ProgressBar` | A native `<progress>` with a visible label; indeterminate when it has no value | |
| `Pagination` | Page links or buttons, with the current page marked | |
| `Skeleton` | A placeholder that pulses while content loads | |
| `Tooltip` | A short description shown on hover and focus | |
| `Field` | The label, hint and message around any control, for your own controls | |

Every component takes `label`, and most take `hint` (help read with the control), `error` (a message you supply;
bound components show the form's own), `required`, `disabled`, `className` and `classNames`.

Every prop and return value: [api.md](api.md).
