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

### Numbers and money

`NumberField` is a text input with `role="spinbutton"`, not `type="number"`: the browser's number input differs
between engines in what it accepts and what it reports while the text is incomplete, and the mouse wheel can change
its value. This one keeps what is typed, accepts only characters that can make a number, steps with the arrow keys (Page Up and Page Down
step ten at a time), and brings the value into `min` and `max` when the field is left.

`CurrencyField` holds the amount as a **decimal string** such as `"12.50"`, never as a floating-point number, so
no cent is lost to rounding. It shows the currency's symbol on the correct side, sets the decimal places from the
currency (`JPY` has none), and writes the places in when the field is left. Use a decimal library, or send the
string to your server as it is.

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

### Dates

`DateField` is the browser's own picker (`type` is `date`, `datetime-local`, `time`, `month` or `week`), so it
brings the phone's date wheel and the browser's keyboard support. Its value is the text the browser gives
(`"2026-12-17"`), **not a `Date`**: a `Date` carries a time zone that a calendar day does not have. `min` and `max`
are strings of the same form. The pickers look different in each browser, and the part of the control that opens
the calendar is the browser's, so the stylesheet cannot change it.

### Search

`SearchField` is an `<input type="search">`. Its clear button is shown only when there is something to clear, is
at least 24 pixels square, and puts focus back in the field. Escape also clears. `onSearch(value)` is called when
Enter is pressed. It works bound, controlled and uncontrolled.

### Combobox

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

### FileDrop

A real `<button>` (always there, so nobody has to drag) next to an area that takes dropped files. Files are held
as a `File[]`; with `multiple`, new files are added to the ones already chosen (the same file is not added twice),
and without it a new file replaces the old. Each file is listed with its size and a remove button, and focus goes
back to the choose button after one is removed.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { FileDrop } from '@koiwu/react-hooklink-ui/forms';

export function Photos() {
  const form = useForm<{ photos: File[] }>({ initialValues: { photos: [] }, onSubmit: () => {} });
  return (
    <form {...form.formProps}>
      <FileDrop form={form} name="photos" label="Photos" accept="image/*" multiple maxSize={5_000_000} maxFiles={4} hint="PNG or JPG, up to 5 MB each" />
    </form>
  );
}
```

`accept`, `maxSize` and `maxFiles` turn files away with a message (and `onReject`, for your own handling); the
message words are `formatReject`, `buttonLabel`, `dropLabel`, `removeLabel` and `filesLabel`, so it can be
translated. **This checks files for the person's benefit, not for your security**: a browser can be made to send
anything, so check type and size again on the server. Files are compared by identity (the same `File` object), so the field counts as
changed whenever it holds different `File` objects than it started with.

### Slider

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

### Progress, loading, steps and pages

```tsx
import { Pagination, ProgressBar, Skeleton, Steps } from '@koiwu/react-hooklink-ui/forms';

export function Status({ page, onPage }: { page: number; onPage: (page: number) => void }) {
  return (
    <>
      <ProgressBar label="Uploading" value={42} />
      <ProgressBar label="Preparing" />
      <Skeleton lines={3} label="Loading comments" />
      <Steps steps={[{ label: 'Account' }, { label: 'Payment', description: 'Card or invoice' }, { label: 'Review' }]} current={1} />
      <Pagination page={page} pageCount={20} onPageChange={onPage} href={(n) => `?page=${n}`} />
    </>
  );
}
```

- **`ProgressBar`** is a `<progress>` with a visible `<label>`. With no `value` it is indeterminate: it slides, or
  shows stripes when motion is reduced. `formatValue(value, max)` sets what is shown and read ("42 of 100 files").
- **`Skeleton`** is hidden from assistive technology, so a screen reader does not read blank blocks. Give it a
  `label` and it becomes a `role="status"` that says so ("Loading comments"). The pulse stops when motion is reduced.
- **`Steps`** is a `<nav>` with an ordered list; the current step has `aria-current="step"`, and a completed step
  says "completed" after its name. With `onStepChange`, completed steps are buttons that go back.
- **`Pagination`** is a `<nav>`. With `href` each page is a real link, so it can open in a new tab and be followed
  by a search engine; plain clicks call `onPageChange` instead of navigating, and Ctrl, Cmd and middle clicks are left
  to the browser. Without `href` the pages are buttons. The current page has `aria-current="page"`. Previous at the
  first page and Next at the last use `aria-disabled` and stay focusable, so focus is not lost when the last
  page is reached. It renders nothing when there are fewer than two pages. `pageItems(page, count, siblings, boundaries)`
  is exported if you want the list of pages for your own markup.

### Tooltip

A short description shown on hover and on focus. You render the element, and the tooltip gives you what it needs:

```tsx
import { Tooltip } from '@koiwu/react-hooklink-ui/forms';

export function Save() {
  return (
    <Tooltip content="Saves the form without sending it" placement="bottom">
      {(trigger) => (
        <button type="button" {...trigger}>
          Save draft
        </button>
      )}
    </Tooltip>
  );
}
```

The tooltip is wired as a **description** (`aria-describedby`), not a name: a control still needs its own name.
The element you render is yours, so its size is yours: keep it at least 24 by 24 CSS pixels (WCAG 2.5.8).
Hover shows it after `delay` (300 ms), focus shows it at once, Escape hides it without moving focus, and the pointer
can move onto the tooltip without it closing. Touch screens never show it, so put nothing in it that is needed to
use the page. The tooltip is placed by CSS from `placement` (`top`, `bottom`, `start`, `end`), with no measuring
and no collision detection: it can be cut off at the edge of the page, so choose the side with room.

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

Import the stylesheet once: `import '@koiwu/react-hooklink-ui/forms.css'`. It styles every component and is about 5 KB gzipped; it is one file, so it is the same size whichever components you use.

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

## Accessibility

What is built in: labels for every control; hints and messages tied by `aria-describedby`; `aria-invalid` and
`required`; error messages in a live region; groups as `fieldset`/`legend` or `role="radiogroup"` with a label;
targets of at least 24 by 24 CSS pixels; visible focus; reflow to 320px wide; no hidden-only state.

What it is tested with: axe (WCAG 2.2 A and AA rules, with colour contrast and target size) in Chromium, Firefox
and WebKit, in light and dark, including with error messages showing, an open combobox list, a shown tooltip, and
a file list with a message; keyboard operation (arrows through a combobox and a slider; Tab and Enter through pages; Escape to
dismiss a tooltip or a list; Enter that chooses an option without submitting); right-to-left; reduced motion; server-rendered HTML.

What it is not tested with: screen readers other than by the roles and names they read; real phones; assistive
technology other than a browser's. Your page's colours, copy and structure decide whether the whole page is
accessible.

## Size

With React and the hooks package left out, a typical form (text, password, select, checkbox, error summary and
submit button) is about 2.2 KB of JavaScript gzipped. Every one of the 24 components together is about 9.2 KB, and the
largest alone (`FileDrop`) is about 2.5 KB, which includes the shared label and message code. The stylesheet is
about 5 KB gzipped and is one file. Each component can be imported alone and the rest is left out of your bundle.
`npm run size` prints each one, and fails when a budget is passed. The package has no side effects.

## License

MIT
