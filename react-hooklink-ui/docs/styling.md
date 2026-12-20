<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Styling and the stylesheets

## Styling

Each entry has its own stylesheet. Import the ones for the entries you use, once, for example in your app's root component. Without them the components still work, but they are unstyled.

| You import from | Also import |
|---|---|
| `@koiwu/react-hooklink-ui/forms` | `@koiwu/react-hooklink-ui/forms.css` |
| `@koiwu/react-hooklink-ui/table` | `@koiwu/react-hooklink-ui/forms.css` and `@koiwu/react-hooklink-ui/table.css` (the table uses the form controls) |
| `@koiwu/react-hooklink-ui/charts` | `@koiwu/react-hooklink-ui/charts.css` |

`forms.css` styles every form component and is about 5 KB gzipped; it is one file, so it is the same size whichever components you use.

### Variables

Set these on `:root`, or on any element to change the components inside it.

| Variable | Default (light) | |
|---|---|---|
| `--hl-font` | `system-ui, sans-serif` | |
| `--hl-font-size` | `1rem` | |
| `--hl-line-height` | `1.5` | |
| `--hl-radius` | `0.5rem` | Corners of inputs and buttons |
| `--hl-space` | `0.375rem` | Inside a field: between its label, control, hint and message |
| `--hl-gap` | `1rem` | Between fields, and between table parts |
| `--hl-control-height` | `2.75rem` | Height of inputs and buttons |
| `--hl-target` | `1.5rem` | Size of checkboxes and radios; never below 24px (WCAG 2.5.8) |
| `--hl-border-width` | `1px` | |
| `--hl-duration` | `150ms` | Transitions; `0s` with reduced motion |
| `--hl-color-text`, `--hl-color-muted` | | Text and secondary text |
| `--hl-color-surface`, `--hl-color-surface-muted` | | Page and input backgrounds |
| `--hl-color-border` | | Borders of controls |
| `--hl-color-accent`, `--hl-color-on-accent` | | Checked controls, buttons, and text on them |
| `--hl-color-danger` | | Error messages and invalid borders |
| `--hl-color-focus` | | Focus ring |

The dark scheme follows `prefers-color-scheme`. Force a scheme with `data-hl-theme="light"` or
`data-hl-theme="dark"` on `<html>` or any ancestor. If you change colours, check their contrast: the defaults
meet 4.5:1 for text and 3:1 for control borders and the focus ring; yours might not.

```css
:root {
  --hl-color-accent: #6d28d9;
  --hl-radius: 0.25rem;
}
```

### Parts and states

Every element has `data-hl` (the component) or `data-hl-part` (the part), so you can style it without class names:

| Component (`data-hl`) | Parts (`data-hl-part`) |
|---|---|
| `field` | `label`, `required`, `control`, `hint`, `error`, and the input parts below |
| (text controls) | `input`, `textarea`, `select`, `password`, `toggle`, `option` |
| (choice controls) | `option`, `text`, `track`, `thumb` |
| `state-switch` | the track; `thumb` and `option` inside it |
| `submit-button` | |
| `error-summary` | `title`, `formError`, `list`, `item`, `link` |
| (search) | `search`, `input`, `clear` |
| (number, currency) | `input`; currency also `currency-box` (with `data-position="before"` or `"after"`) and `currency` |
| (slider) | `slider`, `input`, `output` |
| (combobox) | `combobox`, `input`, `popup`, `listbox`, `option` (with `data-active`, `data-selected`), `empty`, `status` |
| (file drop) | `dropzone` (with `data-dragging`), `button`, `drop`, `files`, `file`, `name`, `size`, `remove`, `status` |
| `progress` | `header`, `label`, `value`, `bar`; `data-indeterminate` when it has no value |
| `skeleton` | `blocks`, `block`, `label`; `data-shape` is `text`, `rect` or `circle` |
| `pagination` | `list`, `item`, `link` (with `data-kind`), `gap` |
| `steps` | `list`, `step`, `marker`, `text`, `label`, `description`, `status`; `data-state` is `complete`, `current` or `upcoming` |
| `tooltip` | `popup`; `data-placement`, `data-open` |

States are attributes on the `field` root: `data-invalid`, `data-disabled`, `data-required`, `data-readonly`;
`data-hl-kind` is `control`, `radiogroup` or `group`, and `data-hl-layout="inline"` marks checkbox-like fields.
A `StateSwitch` has `data-count` and `data-index`; a busy `SubmitButton` has `data-busy`.

```css
[data-hl="field"][data-invalid] [data-hl-part="label"] { color: var(--hl-color-danger); }
```

### Class names

Every component takes `className` (the root) and `classNames`, an object with a class for each part:

```tsx
import { TextField } from '@koiwu/react-hooklink-ui/forms';

export function Styled() {
  return <TextField label="Email" classNames={{ input: 'rounded border px-3', label: 'font-medium', error: 'text-red-700' }} />;
}
```

### Tailwind, and other CSS

The stylesheet is in `@layer hooklink`, and layers lose to anything outside a layer, so your styles win. If you
use Tailwind v4 or other layered CSS, declare the order once, with `hooklink` first, so the utilities come after:

```css
@layer hooklink, base, components, utilities;
```

### Right-to-left, forced colours, reduced motion

Layout uses logical properties, so right-to-left pages work, and the `StateSwitch` thumb follows the direction.
In forced-colors mode the components use system colours and keep their borders. With `prefers-reduced-motion: reduce`
nothing slides or fades.
