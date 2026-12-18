# @koiwu/react-hooklink-ui

Accessible form components for React, made to work with the form hooks in
[`@koiwu/react-hooklink`](https://www.npmjs.com/package/@koiwu/react-hooklink). Plain HTML elements, one stylesheet
you can override, no dependencies besides React and the hooks package.

- **The right elements.** Labels are `<label>`, groups are `<fieldset>`, a switch is an `<input role="switch">`,
  and a multi-state switch is a set of radio buttons. Names, descriptions and errors are tied to the control by
  `id`, so a screen reader reads them with it.
- **Styled by a stylesheet you can change.** Every part has a `data-hl-part` attribute, every state a `data-*`
  attribute, and every colour and size is a CSS variable. The stylesheet is in `@layer hooklink` with
  zero specificity, so your own CSS wins without `!important`.
- **Works with or without a form.** Pass `form` and `name` and the component reads, writes and validates that
  field. Leave them out and it is an ordinary controlled or uncontrolled input.
- **Server rendering safe.** Nothing touches `window` during render. No component sets an inline `style`, so a strict
  Content-Security-Policy is fine.

Built toward WCAG 2.2 AA. It is tested with axe (including colour contrast and target size) in Chromium, Firefox
and WebKit, in light and dark. That is not a conformance claim: automated checks find only some problems, and
your page decides the rest. See [Accessibility](#accessibility).

## Install

```bash
npm install @koiwu/react-hooklink-ui @koiwu/react-hooklink
```

React 18 or 19. ES modules only.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { SubmitButton, TextField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';

export function SignUp() {
  const form = useForm({
    initialValues: { email: '' },
    fields: { email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') } },
    onSubmit: (values) => console.log(values),
  });
  return (
    <form {...form.formProps}>
      <TextField form={form} name="email" label="Email" type="email" autoComplete="email" required />
      <SubmitButton form={form}>Sign up</SubmitButton>
    </form>
  );
}
```

`name` is checked against your form's values by TypeScript: `name="emial"` is a compile error, and nested
paths such as `"address.street"` and `"items.0.sku"` work.

## Components

| Component | What it is | Value |
|---|---|---|
| `TextField` | Text, email, tel, url or search input | `string` |
| `PasswordField` | Password input with a show/hide button | `string` |
| `TextArea` | Multi-line text | `string` |
| `Select` | Native `<select>`, with an optional placeholder | `string` |
| `Checkbox` | One checkbox, can be indeterminate | `boolean` |
| `Switch` | On/off, `role="switch"` | `boolean` |
| `RadioGroup` | One of several, as a labelled group of radio buttons | `string` |
| `CheckboxGroup` | Several of several | `string[]` |
| `StateSwitch` | A switch with 2 to 7 states | `string` |
| `SubmitButton` | Submit, busy while submitting | |
| `ErrorSummary` | Lists what needs fixing, with links to the fields | |
| `Field` | The label, hint and message around any control, for your own controls | |

Not built yet (the plan has them before the 1.2 launch): `SearchField`, `NumberField`, `CurrencyField`, `DateField`,
`Combobox`, `Slider`, `FileDrop`, `Steps`, `ProgressBar`, `Pagination`, `Skeleton`, `Tooltip`.

Every component takes `label`, and most take `hint` (help read with the control), `error` (a message you supply;
bound components show the form's own), `required`, `disabled`, `className` and `classNames`.

### Bound to a form, or not

```tsx
import { useState } from 'react';
import { Switch, TextField } from '@koiwu/react-hooklink-ui/forms';

export function Unbound() {
  const [name, setName] = useState('');
  return (
    <>
      <TextField label="Name" value={name} onChange={(event) => setName(event.target.value)} />
      <Switch label="Notifications" defaultChecked />
    </>
  );
}
```

Your own `onChange`, `onBlur` and other handlers keep working when a component is bound: yours run after the
form's. Typing in one bound field renders only that field.

### StateSwitch

A switch with more than two states, for a setting such as Off / Auto / On. The `switch` role has only on and
off, so this is a labelled group of 2 to 7 radio buttons drawn as a track with a sliding thumb. Arrow keys move
between states, and Tab leaves the group in one step.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { StateSwitch } from '@koiwu/react-hooklink-ui/forms';

export function Heating() {
  const form = useForm({ initialValues: { mode: 'auto' } });
  return (
    <StateSwitch
      form={form}
      name="mode"
      label="Heating"
      hint="Auto follows the schedule"
      options={[
        { value: 'off', label: 'Off' },
        { value: 'auto', label: 'Auto' },
        { value: 'on', label: 'On' },
      ]}
    />
  );
}
```

Fewer than 2 or more than 7 options throws a `RangeError`. The thumb is placed by CSS from `data-count` and
`data-index`, so there is no inline style and no measuring; with reduced motion it jumps instead of sliding.

### Errors

A bound component shows the form's message under the control, in a `<p aria-live="polite">` that is always in the
page, so a message that appears is announced. After a failed submit the form moves focus to the first invalid field.
`ErrorSummary` adds a list at the top of the form; each message is a link to its field.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { ErrorSummary, SubmitButton, TextField } from '@koiwu/react-hooklink-ui/forms';

export function Contact() {
  const form = useForm({
    initialValues: { name: '', email: '' },
    fields: {
      name: { validate: (value) => (value ? undefined : 'Enter your name') },
      email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') },
    },
    onSubmit: () => {},
  });
  return (
    <form {...form.formProps}>
      <ErrorSummary form={form} labels={{ name: 'Name', email: 'Email' }} />
      <TextField form={form} name="name" label="Name" />
      <TextField form={form} name="email" label="Email" />
      <SubmitButton form={form}>Send</SubmitButton>
    </form>
  );
}
```

`SubmitButton` sets `aria-busy` while the form is submitting and ignores presses, but stays focusable: a
`disabled` button would drop the focus the person had.

## Styling

Import the stylesheet once: `import '@koiwu/react-hooklink-ui/forms.css'`. It is about 2.8 KB gzipped.

### Variables

Set these on `:root`, or on any element to change the components inside it.

| Variable | Default (light) | |
|---|---|---|
| `--hl-font` | `system-ui, sans-serif` | |
| `--hl-font-size` | `1rem` | |
| `--hl-line-height` | `1.5` | |
| `--hl-radius` | `0.5rem` | Corners of inputs and buttons |
| `--hl-space` | `1rem` | Between fields |
| `--hl-gap` | `0.375rem` | Between a label, control, hint and message |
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

## Accessibility

What is built in: labels for every control; hints and messages tied by `aria-describedby`; `aria-invalid` and
`required`; error messages in a live region; groups as `fieldset`/`legend` or `role="radiogroup"` with a label;
targets of at least 24 by 24 CSS pixels; visible focus; reflow to 320px wide; no hidden-only state.

What it is tested with: axe (WCAG 2.2 A and AA rules, with colour contrast and target size) in Chromium, Firefox
and WebKit, in light and dark, including with error messages showing; keyboard operation; right-to-left; reduced
motion; server-rendered HTML.

What it is not tested with: screen readers other than by the roles and names they read; real phones; assistive
technology other than a browser's. Your page's colours, copy and structure decide whether the whole page is
accessible.

## Size

Every component together is about 3 KB gzipped (JavaScript) and 2.8 KB (CSS), with React and the hooks package
left out. Each component can be imported alone and the rest is left out of your bundle. `npm run size` prints
each one. The package has no side effects.

## License

MIT
