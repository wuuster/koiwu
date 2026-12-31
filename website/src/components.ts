import { aiComponentDocs } from './aiComponents';

/** One page for each component, table part, chart and data hook of the two packages. */
export type Group =
  | 'Form fields'
  | 'Choices'
  | 'Form parts'
  | 'Feedback and navigation'
  | 'Table'
  | 'Charts'
  | 'Data hooks'
  | 'Chat and streaming'
  | 'Tools, data and forms';

/** `ai` is the AI package's components, which need its stylesheet; `aiHooks` its hooks and helpers; `aiData` its `/data` entry. */
export type Entry = 'forms' | 'table' | 'charts' | 'data' | 'ai' | 'aiHooks' | 'aiData';

/** What to import from, and the package it needs. */
export const importPaths: Record<Entry, { from: string; css?: string }> = {
  forms: { from: '@koiwu/react-hooklink-ui/forms', css: '@koiwu/react-hooklink-ui/forms.css' },
  table: { from: '@koiwu/react-hooklink-ui/table', css: '@koiwu/react-hooklink-ui/table.css' },
  charts: { from: '@koiwu/react-hooklink-ui/charts', css: '@koiwu/react-hooklink-ui/charts.css' },
  data: { from: '@koiwu/react-hooklink-data/react' },
  ai: { from: '@koiwu/react-hooklink-ai', css: '@koiwu/react-hooklink-ai/styles.css' },
  aiHooks: { from: '@koiwu/react-hooklink-ai' },
  aiData: { from: '@koiwu/react-hooklink-ai/data' },
};

/** The package a page's install line and availability come from. */
export const packageOfEntry = (entry: Entry): 'ui' | 'data' | 'ai' =>
  entry === 'data' ? 'data' : entry === 'ai' || entry === 'aiHooks' || entry === 'aiData' ? 'ai' : 'ui';

/** Styles needed by the examples, in import order, shared by HTML and Markdown. */
export function stylesFor(entry: Entry): string[] {
  const entries: Entry[] = entry === 'charts' ? ['forms', 'table', 'charts']
    : entry === 'table' ? ['forms', 'table'] : [entry];
  return entries.flatMap(key => importPaths[key].css ? [importPaths[key].css!] : []);
}

export interface ComponentDoc {
  group: Group;
  entry: Entry;
  /** The title in search results, before " | Hooklink". */
  does: string;
  when: string;
  /** 100 to 160 characters. */
  description: string;
  lead: string;
  /** Name, type, what it does. */
  props: Array<[string, string, string]>;
  /** How to use it, and what to know. */
  notes: string[];
  related: string[];
  /** Code for a real app, beside the live demo: what to write around the piece. */
  example?: { intro: string; code: string };
}

const bound: [string, string, string] = ['form, name', 'Form<T>, Path<T>', 'Pass both to bind this control to a field managed by `useForm`. Omit both for a standalone control.'];
const label: [string, string, string] = ['label', 'ReactNode', 'The visible label. Required: every field has one, and it is tied to the control.'];
const hint: [string, string, string] = ['hint', 'ReactNode', 'Help text below the control, linked with `aria-describedby`.'];
const error: [string, string, string] = ['error', 'ReactNode', 'A message to show. When the field is bound to a form, its error shows here by itself.'];
const classNames: [string, string, string] = ['classNames', 'Partial<Record<Part, string>>', 'A class for each named part, for Tailwind or your own CSS.'];
const field = [bound, label, hint, error];

export const componentDocs = {
  // ---- Form fields ----
  TextField: {
    when: 'Ask for a short value such as a name, email address or phone number.',
    group: 'Form fields',
    entry: 'forms',
    does: 'a text input with label and error',
    description: 'TextField is an accessible React text, email, tel or url input with a label, hint and error tied to it, bound to useForm or used on its own.',
    lead: 'The everyday input. It draws a label, the input, a hint and an error message, and connects them so a screen reader reads all four.',
    props: [...field, ['type', "'text' | 'email' | 'tel' | 'url' | 'search' | 'password'", 'The input type. Default `text`. Use `PasswordField` for passwords and `NumberField` for numbers.'], ['required', 'boolean', 'Marks the label with an asterisk and sets `aria-required`.'], classNames],
    notes: [
      'Every other `<input>` attribute works: `autoComplete`, `inputMode`, `maxLength`, `placeholder`.',
      'Bound to a form, it renders only itself when you type, so a big form stays fast. Your own `onChange` and `onBlur` still run, after the form\'s.',
      'Set `autoComplete` for names, emails and addresses. It helps password managers and is required to meet WCAG 1.3.5 on such fields.',
      'The error appears under the field and is announced when it changes. Focus moves to the first invalid field after a failed submit.',
    ],
    related: ['PasswordField', 'TextArea', 'Field', 'ErrorSummary'],
  },
  PasswordField: {
    when: 'Give someone a way to check a secret they have just typed before submitting it.',
    group: 'Form fields',
    entry: 'forms',
    does: 'a password input with a show button',
    description: 'PasswordField is an accessible React password input with a show or hide button, label, hint and error, bound to useForm or used on its own.',
    lead: 'A password input with a button that shows the characters, so people can check what they typed instead of typing twice.',
    props: [...field, ['showLabel', 'string', 'The accessible name of the button. Default “Show password”; it switches to hide while the text is visible.'], ['autoComplete', 'string', '`current-password` to sign in, `new-password` to choose one. Password managers rely on it.'], classNames],
    notes: [
      'The show button is a real `<button type="button">`, so it is in the tab order and works with Enter and Space.',
      'Do not block paste. Password managers paste, and blocking it makes passwords weaker.',
      'Put the rules in `hint` (“8 characters or more”) rather than only in the error, so nobody has to fail to learn them.',
    ],
    related: ['TextField', 'ErrorSummary', 'SubmitButton'],
  },
  TextArea: {
    when: 'Collect a response that may span several lines.',
    group: 'Form fields',
    entry: 'forms',
    does: 'a multi-line text input',
    description: 'TextArea is an accessible React multi-line text field with a label, hint and error, bound to useForm or used on its own. Every textarea attribute works.',
    lead: 'A multi-line text field with the same label, hint and error as the rest.',
    props: [...field, ['rows', 'number', 'The visible height in lines.'], ['maxLength', 'number', 'A hard limit. Show the remaining count in `hint` if it matters.'], classNames],
    notes: [
      'The browser\'s drag handle in the corner still resizes it, if the stylesheet you use leaves it.',
      'A live character counter is best as a polite `role="status"` line, not as part of the label, so it does not get re-read on every key.',
    ],
    related: ['TextField', 'Field'],
  },
  SearchField: {
    when: 'Give people a quick way to search and then clear the query.',
    group: 'Form fields',
    entry: 'forms',
    does: 'a search input with a clear button',
    description: 'SearchField is an accessible React search input with a clear button that shows only when there is text. Escape clears it and Enter calls onSearch.',
    lead: 'A search box. The clear button appears only when there is something to clear, and Escape does the same.',
    props: [...field, ['onSearch', '(value: string) => void', 'Called when Enter is pressed. Not called on every keystroke.'], ['clearLabel', 'string', 'The accessible name of the clear button.'], classNames],
    notes: [
      'It is an `<input type="search">`, so mobile keyboards offer a Search key.',
      'The clear button puts focus back in the field, so a keyboard user can keep typing.',
      'For filtering a table as the person types, bind `value` to state and pass it to the data table\'s search. The table already has its own search box.',
    ],
    related: ['TextField', 'Combobox', 'DataTable'],
  },
  DateField: {
    when: 'Ask for a calendar date, such as a birthday or delivery day.',
    group: 'Form fields',
    entry: 'forms',
    does: 'the browser\'s date and time pickers',
    description: 'DateField wraps the browser date, time, month and week pickers in an accessible React field. Its value is text such as 2026-12-17, never a Date.',
    lead: 'The browser\'s own picker, with the same label, hint and error as every other field.',
    props: [...field, ['type', "'date' | 'datetime-local' | 'time' | 'month' | 'week'", 'Which picker. Default `date`.'], ['min, max', 'string', 'Limits, written as the value is: `2026-12-31`.'], classNames],
    notes: [
      'The value is the text the browser gives (`"2026-12-17"`), not a `Date`. A calendar day has no time zone, and a `Date` does.',
      'Phones show their date wheel and desktop browsers their calendar, with the keyboard support each has. The stylesheet cannot restyle the part that opens the calendar.',
      'Keep the date as text until you need to calculate with it, and convert in one place.',
    ],
    related: ['TextField', 'ColumnFilter'],
  },
  NumberField: {
    when: 'Collect a quantity that people may want to adjust in small steps.',
    group: 'Form fields',
    entry: 'forms',
    does: 'a number input with stepping',
    description: 'NumberField is an accessible React number input with arrow-key stepping, min and max, and no mouse-wheel surprises. It keeps what is typed until you leave.',
    lead: 'A number typed as text, with steppers on the arrow keys. It does not use `type="number"`, and that is deliberate.',
    props: [bound, label, hint, error, ['value', 'number | null', 'The value when not bound. `null` is empty.'], ['onValueChange', '(value: number | undefined) => void', 'Called with the number, or `undefined` when the field is empty.'], ['min, max, step', 'number', 'Limits and step. Arrow Up and Down step; Page Up and Down step ten at a time.'], ['decimalSeparator', "'.' | ','", 'Which character the person types for decimals.']],
    notes: [
      'Browsers disagree about what `type="number"` accepts and reports while the text is half-typed, and the mouse wheel can change its value by accident. This field uses `role="spinbutton"` and an ordinary text input instead.',
      'Only characters that can make a number are accepted. The value is pulled into `min` and `max` when the field is left, not while typing.',
      'For money use `CurrencyField`: floating-point numbers lose cents.',
    ],
    related: ['CurrencyField', 'Slider', 'TextField'],
  },
  CurrencyField: {
    when: 'Collect a monetary amount when the currency and decimal places matter.',
    group: 'Form fields',
    entry: 'forms',
    does: 'a money input held as a decimal string',
    description: 'CurrencyField is an accessible React money input. It shows the currency symbol on the right side and holds the amount as a decimal string, never a float.',
    lead: 'An amount of money. It is held as text such as `"12.50"`, so no cent is lost to rounding.',
    props: [bound, label, hint, error, ['currency', 'string', 'An ISO code such as `EUR` or `JPY`. Sets the symbol and the decimal places.'], ['locale', 'string', 'Where the symbol goes and how it looks, for example `fr-FR`.'], ['digits', 'number', 'Override the decimal places.'], ['allowNegative', 'boolean', 'Accept a minus sign. Default off.'], ['decimalSeparator', "'.' | ','", 'Which character the person types.'], ['value, onValueChange', 'string, (value: string) => void', 'The amount when not bound.']],
    notes: [
      'Send the string to your server as it is, or read it with a decimal library. Do not turn it into a number first.',
      'The decimal places are written in when the field is left: `12.5` becomes `12.50`. Yen has none.',
      'Only digits and the separator can be typed, so the value is always one that can be parsed.',
    ],
    related: ['NumberField', 'TextField'],
  },
  Select: {
    when: 'Save space when someone must pick one option from a familiar list.',
    group: 'Form fields',
    entry: 'forms',
    does: 'a native select with label and error',
    description: 'Select is an accessible React native select with a label, hint, error and placeholder, bound to useForm or used on its own, from a list of options.',
    lead: 'The browser\'s own `<select>`, which is the best dropdown for short lists on every device.',
    props: [...field, ['options', '{ value: string; label: ReactNode; disabled?: boolean }[]', 'The choices.'], ['placeholder', 'string', 'A first, empty option such as “Choose a plan”.'], classNames],
    notes: [
      'A native select opens the platform\'s own list, with full keyboard and screen reader support and a good phone picker. Prefer it for up to about fifteen options.',
      'For a long list the person searches, use `Combobox`.',
      'With a `placeholder` and `required`, the empty option fails validation until something is chosen.',
    ],
    related: ['Combobox', 'RadioGroup', 'StateSwitch'],
  },
  Combobox: {
    when: 'Let someone type part of a name to find it in a long list.',
    group: 'Form fields',
    entry: 'forms',
    does: 'a searchable list input',
    description: 'Combobox is an accessible React input with a list that narrows as you type, following the ARIA combobox pattern, with results announced to screen readers.',
    lead: 'Filter a list as you type and choose a match with the keyboard or pointer. Use a Select for short, fixed lists.',
    props: [
      ...field,
      ['options', 'readonly ComboboxOption[]', 'Give each option a `value` and a visible `label`. Set `disabled: true` to skip an option.'],
      ['value, defaultValue', 'string', 'Pass `value` to control the selection or `defaultValue` for an initial choice. An empty string means no selection.'],
      ['onValueChange', '(value: string) => void', 'Receives the chosen value when the selection changes.'],
      ['onInputChange', '(text: string) => void', 'Receives the search text as the user types.'],
      ['filter', 'false | (option, text) => boolean', 'By default, labels match anywhere, ignoring case. Use `false` for results filtered on the server.'],
      ['allowCustom', 'boolean', 'Accept text outside the options. Defaults to `false`.'],
      ['limit', 'number', 'Maximum number of matches shown. Defaults to 100. This example shows six.'],
      ['emptyLabel', 'string', 'Text shown and announced when no results match.'],
      ['resultsLabel', '(count: number) => string', 'Formats the result count for screen readers.'],
    ],
    notes: [
      'Down and Up open the list and move through it, skipping disabled options. Enter chooses without submitting the form. Escape closes.',
      'Store the selected option’s `value` with `onValueChange`. Use `onInputChange` for the search text, which can change before a selection is made.',
      'When the field is left, text equal to an option\'s label counts as choosing it. Other text goes back to the chosen option, unless `allowCustom` is set.',
    ],
    related: ['Select', 'SearchField'],
  },
  Slider: {
    when: 'Let people adjust a setting by feel, such as volume or brightness.',
    group: 'Form fields',
    entry: 'forms',
    does: 'a range slider with a visible value',
    description: 'Slider is an accessible React range input with a label, a formatted value readout, min, max and step, bound to useForm or used on its own.',
    lead: 'A range input with the current value shown beside it. Use it where a rough value is fine, not where an exact number must be typed.',
    props: [...field, ['min, max, step', 'number', 'The range and step.'], ['value, onValueChange', 'number, (value: number) => void', 'The value when not bound.'], ['formatValue', '(value: number) => string', 'How the readout looks, for example `${value}%`.'], ['showValue', 'boolean', 'Hide the readout.']],
    notes: [
      'It is a native `<input type="range">`: arrow keys, Home, End and Page Up and Down work, and touch dragging is the browser\'s.',
      '`formatValue` sets `aria-valuetext` too, so a screen reader says “40 percent” rather than “40”.',
      'If people need an exact number, pair it with a `NumberField`.',
    ],
    related: ['NumberField', 'ProgressBar'],
  },
  FileDrop: {
    when: 'Let someone bring a local file into a form by dropping it or browsing for it.',
    group: 'Form fields',
    entry: 'forms',
    does: 'a file picker with drag and drop',
    description: 'FileDrop is an accessible React file input with drag and drop, accept, size and count limits, a file list with remove buttons and clear messages.',
    lead: 'A file picker that also takes drops. It checks type, size and count, and tells the person what was refused and why.',
    props: [...field, ['files, onFilesChange', 'File[], (files: File[]) => void', 'The chosen files when not bound.'], ['accept', 'string', 'Types, as for `<input accept>`: `image/*,.pdf`.'], ['multiple', 'boolean', 'Allow more than one file.'], ['maxSize, maxFiles', 'number', 'Limits, in bytes and in files.'], ['onReject', '(rejections: FileRejection[]) => void', 'Called with the files that were refused and the reason: `type`, `size` or `count`.'], ['formatReject', '(rejections, limits) => string', 'The message shown. Replace it to translate.']],
    notes: [
      'There is always a real button, so the picker works with a keyboard and a screen reader. Dropping is an extra, never the only way.',
      'Nothing is uploaded. You get `File` objects: read them, or send them wherever you like.',
      '`accept`, `maxSize` and `maxFiles` are checked for dropped files as well as chosen ones, and each refusal is reported through `onReject`.',
      'The data engine takes `File[]` directly: pass the chosen files to `useDataSource`.',
    ],
    related: ['useDataSource', 'DataTable', 'ProgressBar'],
  },

  // ---- Choices ----
  Checkbox: {
    when: 'Let someone make one independent choice, such as including a receipt.',
    group: 'Choices',
    entry: 'forms',
    does: 'a checkbox for one yes or no',
    description: 'Checkbox is an accessible React checkbox with a label, hint and error, with an indeterminate state, bound to useForm or used on its own.',
    lead: 'One yes or no. For several choices from a list, use `CheckboxGroup`.',
    props: [...field, ['indeterminate', 'boolean', 'The “some selected” state, set on the element for you.'], ['checked, defaultChecked', 'boolean', 'The value when not bound.'], classNames],
    notes: [
      'The label sits beside the box and both are clickable. The box is at least 24 pixels square.',
      'A terms box is the classic case: set `required` in the form\'s rules, and the error reads “Accept the terms to continue”.',
      'Use a `Switch` for something that takes effect at once.',
    ],
    related: ['CheckboxGroup', 'Switch'],
  },
  Switch: {
    when: 'Let someone turn a setting on or off immediately.',
    group: 'Choices',
    entry: 'forms',
    does: 'an on and off switch',
    description: 'Switch is an accessible React on and off switch built on a checkbox with role switch, with a label and hint, bound to useForm or used alone.',
    lead: 'An on and off setting that applies as soon as it is flipped. For a choice that is confirmed with a button, use a checkbox.',
    props: [...field, ['checked, defaultChecked', 'boolean', 'The value when not bound.'], classNames],
    notes: [
      'It is `<input type="checkbox" role="switch">`, so it works with a keyboard (Space) and screen readers say “switch, on”.',
      'The label should name the setting, not the action: “Dark mode”, not “Turn on dark mode”.',
      'For more than two states (Off, Auto, On) use `StateSwitch`.',
    ],
    related: ['StateSwitch', 'Checkbox'],
  },
  RadioGroup: {
    when: 'Present a short list of mutually exclusive choices that people should see together.',
    group: 'Choices',
    entry: 'forms',
    does: 'a group of radio buttons',
    description: 'RadioGroup is an accessible React group of radio buttons in a fieldset with a legend, hint and error, bound to useForm or used on its own.',
    lead: 'One choice from a short list, with every option visible.',
    props: [bound, label, hint, error, ['options', '{ value: string; label: ReactNode; disabled?: boolean }[]', 'The choices.'], ['value, defaultValue, onValueChange', 'string', 'The value when not bound.'], classNames],
    notes: [
      'It is a `<fieldset>` with the label as its `<legend>`, so a screen reader announces the question with each option.',
      'Tab enters the group at the chosen option, and the arrow keys move between options. This is the browser\'s behaviour, not a script.',
      'Up to about five options. For more, use a `Select`.',
    ],
    related: ['Select', 'StateSwitch', 'CheckboxGroup'],
  },
  StateSwitch: {
    when: 'Offer a small set of modes such as Off, Auto and On.',
    group: 'Choices',
    entry: 'forms',
    does: 'a switch with more than two states',
    description: 'StateSwitch is an accessible React switch for two to seven states, such as Off, Auto and On, built from radio buttons with a sliding thumb.',
    lead: 'A switch with more than two states, such as Off, Auto and On.',
    props: [bound, label, hint, error, ['options', '{ value: string; label: ReactNode }[]', 'Two to seven states. Fewer or more throws a `RangeError`.'], ['value, onValueChange', 'string', 'The value when not bound.']],
    notes: [
      'The `switch` role has only on and off, so this is a labelled group of radio buttons drawn as a track. Arrow keys move between states and Tab leaves the group in one step.',
      'The thumb is placed by CSS from `data-count` and `data-index`: no inline style and no measuring. With reduced motion it jumps instead of sliding.',
    ],
    related: ['Switch', 'RadioGroup'],
  },
  CheckboxGroup: {
    when: 'Offer several visible choices when more than one can apply.',
    group: 'Choices',
    entry: 'forms',
    does: 'several checkboxes with one value',
    description: 'CheckboxGroup is an accessible React group of checkboxes in a fieldset, with one array value, a legend, hint and error, bound to useForm or alone.',
    lead: 'Several choices from a list, held together as one array of values.',
    props: [bound, label, hint, error, ['options', '{ value: string; label: ReactNode; disabled?: boolean }[]', 'The choices.'], ['value, defaultValue, onValueChange', 'string[]', 'The chosen values when not bound.'], classNames],
    notes: [
      'A `<fieldset>` and `<legend>`, like `RadioGroup`, so the question is announced with each option.',
      'The form value is an array of the chosen option values. An empty array means none.',
      'Validate “at least one” in the form\'s rules and the error is tied to the whole group.',
    ],
    related: ['Checkbox', 'RadioGroup'],
  },

  // ---- Form parts ----
  Field: {
    when: 'Give a custom control the same label, hint and error treatment as the rest of a form.',
    group: 'Form parts',
    entry: 'forms',
    does: 'label, hint and error around any control',
    description: 'Field is the accessible React wrapper under every Hooklink form component. It wires a label, hint and error to any control you draw, with correct ids.',
    lead: 'The part under every other component. Use it to give a control you drew yourself the same label, hint and error wiring.',
    props: [label, hint, error, ['children', '(control: Control) => ReactNode', 'A function that receives `id`, `aria-describedby`, `aria-invalid` and the flags, and returns your control.'], ['kind', "'control' | 'radiogroup' | 'group'", '`control` for one input; the other two make a fieldset with a legend.'], ['inline', 'boolean', 'Put the label beside the control, as for a checkbox.'], ['required, disabled, readOnly', 'boolean', 'Passed on to the control.'], classNames],
    notes: [
      'Spread what you receive onto your control: `<input {...control} />`. That one line connects the label, the hint and the error.',
      'Everything is plain markup with `data-hl-part` attributes, so you can style any part from your own CSS.',
    ],
    related: ['TextField', 'ErrorSummary'],
  },
  SubmitButton: {
    when: 'Give someone feedback while a form submission is in progress.',
    group: 'Form parts',
    entry: 'forms',
    does: 'a submit button that knows the form',
    description: 'SubmitButton is an accessible React submit button for a Hooklink form. It stays focusable while submitting, so a screen reader is not left with nothing.',
    lead: 'A submit button that reads the form: it marks itself busy while the form submits, and ignores presses until it is done.',
    props: [['form', 'Form<T>', 'The form to submit.'], ['children', 'ReactNode', 'The label. Change it while submitting: “Saving…”.'], ['onClick, disabled', '', 'As on a `<button>`.']],
    notes: [
      'It sets `aria-busy` while the form is submitting and ignores presses, but stays focusable: a `disabled` button would drop the focus the person had.',
      'Put it inside the `<form {...form.formProps}>` element so Enter in a field submits too.',
    ],
    related: ['ErrorSummary', 'TextField'],
  },
  ErrorSummary: {
    when: 'Help someone find the fields that need attention after submitting a long form.',
    group: 'Form parts',
    entry: 'forms',
    does: 'a list of everything wrong with a form',
    description: 'ErrorSummary is an accessible React list of a form\'s errors with links to each invalid field, announced and focused after a failed submit.',
    lead: 'A list of what is wrong, at the top of the form, with a link to each field.',
    props: [['form', 'Form<T>', 'The form to read.'], ['title', 'ReactNode', 'The heading, for example “Fix these to continue”.'], ['labels', 'Record<string, string>', 'Names to show instead of the field path.'], ['headingLevel', '2 | 3 | 4 | 5 | 6', 'Match the page\'s outline.'], classNames],
    notes: [
      'Each message is a link to its field, which helps long forms and people using magnification.',
      'It lists nothing until there is something wrong. After a failed submit the form also moves focus to the first invalid field.',
      'A form-level error (one that belongs to no field, such as “The server is not reachable”) is shown here too.',
      'It does not replace the message under each field. Show both.',
    ],
    related: ['SubmitButton', 'TextField', 'Field'],
  },

  // ---- Feedback and navigation ----
  ProgressBar: {
    when: 'Show how far a task has progressed while someone waits for it to finish.',
    group: 'Feedback and navigation',
    entry: 'forms',
    does: 'a labelled progress bar',
    description: 'ProgressBar is an accessible React progress bar with a name, a value and a formatted readout, or an indeterminate state when the amount is unknown.',
    lead: 'Shows how far something has got, with a name so it is not just a moving bar.',
    props: [['label', 'ReactNode', 'What is progressing: “Uploading report.pdf”.'], ['value, max', 'number', 'Omit `value` for an indeterminate bar.'], ['formatValue', '(value: number, max: number) => string', 'The readout. Default a percentage.'], ['showValue', 'boolean', 'Hide the readout.'], classNames],
    notes: [
      'It is a native `<progress>` with a visible `<label>`, so its name and value are exposed by the browser. Leave out `value` and it is indeterminate.',
      'Screen readers do not announce every change of a progress bar. For a long task, also announce milestones through `useAnnouncer`.',
      'With reduced motion, the indeterminate bar shows stripes instead of sliding.',
    ],
    related: ['Skeleton', 'FileDrop'],
  },
  Skeleton: {
    when: 'Reserve space for content whose shape is known while it loads.',
    group: 'Feedback and navigation',
    entry: 'forms',
    does: 'a loading placeholder',
    description: 'Skeleton is an accessible React loading placeholder in text, rectangle and circle shapes that tells assistive technology what is loading.',
    lead: 'A grey shape that holds the place of content while it loads, so the page does not jump.',
    props: [['shape', "'text' | 'rect' | 'circle'", 'The form. Default `text`.'], ['lines', 'number', 'How many lines of text.'], ['label', 'string', 'What is loading: “Loading profile”. With a label the skeleton is a `role="status"` that says so; the blocks themselves are hidden from assistive technology.'], classNames],
    notes: [
      'The blocks are hidden from assistive technology and the one label is read, so a screen reader does not read twelve empty boxes.',
      'The pulse stops under reduced motion.',
      'Make the skeleton the size of the content that replaces it, or it will cause the layout shift it is meant to prevent.',
    ],
    related: ['ProgressBar'],
  },
  Pagination: {
    when: 'Let readers move through a large collection one page at a time.',
    group: 'Feedback and navigation',
    entry: 'forms',
    does: 'page links with a gap',
    description: 'Pagination is an accessible React page navigation with previous and next, page numbers that collapse with gaps, and the current page marked.',
    lead: 'Links to pages, which collapse with a gap when there are many.',
    props: [['page', 'number', 'The current page, from 1.'], ['pageCount', 'number', 'How many pages. One page or fewer draws nothing.'], ['onPageChange', '(page: number) => void', 'For buttons. For real links, use `href`.'], ['href', '(page: number) => string', 'Make each page a link, for pages that have their own address.'], ['siblings, boundaries', 'number', 'How many pages show around the current one and at each end.'], ['label, pageLabel', 'string, (page: number) => string', 'The navigation\'s name and each link\'s name.']],
    notes: [
      'It is a `<nav>`. The current page has `aria-current="page"`. Previous on the first page and Next on the last use `aria-disabled` and stay focusable, so focus is not lost.',
      'Give it `href` when each page is a place a person might share or reload. Use `onPageChange` for in-page paging, as the table does.',
    ],
    related: ['DataTable', 'Steps'],
  },
  Steps: {
    when: 'Show where someone is in a sequence such as a checkout.',
    group: 'Feedback and navigation',
    entry: 'forms',
    does: 'a list of steps with the current one marked',
    description: 'Steps is an accessible React step indicator for multi-step forms: an ordered list with the current step marked, done steps checked and optional clicks.',
    lead: 'Shows where someone is in a process of several steps.',
    props: [['steps', '{ label: ReactNode; description?: ReactNode }[]', 'The steps, in order.'], ['current', 'number', 'The index of the current step, from 0.'], ['onStepChange', '(index: number) => void', 'Makes finished steps clickable, so people can go back.'], ['orientation', "'horizontal' | 'vertical'", 'Default horizontal.'], ['label, completedLabel', 'string', 'The list\'s name, and the text read for a finished step.']],
    notes: [
      'A `<nav>` with an ordered list: `aria-current="step"` marks the current item, and a completed step says “completed” after its name, so state is never colour alone.',
      'With `onStepChange`, completed steps are buttons that go back. Going forward is for your `useMultiStepForm` to allow or refuse.',
      'Pair it with the `useMultiStepForm` hook, which holds the step and checks each one before moving on.',
    ],
    related: ['useMultiStepForm', 'Pagination', 'ProgressBar'],
  },
  Tooltip: {
    when: 'Explain an unfamiliar control briefly. Keep essential instructions visible on the page.',
    group: 'Feedback and navigation',
    entry: 'forms',
    does: 'a tooltip that opens on hover and focus',
    description: 'Tooltip is an accessible React tooltip that opens on hover and keyboard focus, closes with Escape, stays reachable and is linked to its trigger.',
    lead: 'A short hint on a control. It opens on hover and on focus, and Escape closes it.',
    props: [['content', 'ReactNode', 'The text. Keep it short and never put anything essential or interactive in it.'], ['children', '(trigger) => ReactNode', 'A function that receives props to spread on your trigger element.'], ['placement', "'top' | 'bottom' | 'start' | 'end'", 'Where it appears.'], ['delay', 'number', 'Milliseconds before it opens on hover.'], ['open, onOpenChange', 'boolean, (open: boolean) => void', 'Control it yourself.']],
    notes: [
      'Spread the trigger props on the element: `<button {...trigger}>`. They add `aria-describedby` and the hover and focus handlers.',
      'It stays open while the pointer is over it (WCAG 1.4.13), and Escape dismisses it without moving focus.',
      'A tooltip is for supplementary text. A control\'s name must not live only in a tooltip, and touch users cannot hover.',
    ],
    related: ['Field', 'ProgressBar'],
  },

  // ---- Table ----
  DataTable: {
    when: 'Let readers inspect individual records behind a chart or summary.',
    group: 'Table',
    entry: 'table',
    does: 'a React table for large files',
    description: 'DataTable shows CSV, JSON and NDJSON files in React with sorting, filters, search, pinned columns, editing with undo, and export, in a worker.',
    lead: 'Explore large files in a React table. Sort, filter, search and edit rows in a Web Worker, then export the result without changing the original file.',
    props: [['data', 'UseDataSource', 'From `useDataSource`. The table reads rows from it as they are needed.'], ['label', 'string', 'The table\'s accessible name. Required.'], ['mode', "'pages' | 'scroll'", 'Pages with a pager (default), or one long scroll that draws only the rows in view.'], ['columns', 'Record<string, ColumnConfig>', 'Per column: `header`, `width`, `align`, `render`, `editable`, `validate`, `sortable`, `filterable`, `hidden`, `pinned`.'], ['state, initialState', 'UseDataViewState, options', 'Share the view with other parts, or set the first page size, sort, filters and search.'], ['editable, selectable', 'boolean', 'Edit cells, with undo and redo; pick rows.'], ['toolbar', 'boolean | { search, filters, columns, export }', 'Which tools to show.'], ['columnState, onColumnStateChange', 'ColumnState', 'Control which columns are hidden, pinned and how wide.'], ['pageSizes, rowHeight, exportName, labels', '', 'Page sizes, row height for scroll mode, the export file name, and every text to translate.']],
    notes: [
      'Click a header to sort and shift-click to add a second sort. Each header has a sort state that is announced.',
      '`render` receives the cell\'s text and the row. Nothing is reformatted for you: a number in the file is the same text on screen, so you decide how money or dates look.',
      'Edits are kept by the engine as patches, not written to the file. Undo and redo are in the toolbar and on Ctrl or Command with Z (add Shift for redo).',
      'Scroll mode draws only the rows in view. Above about 250,000 rows the scroll bar is mapped to the rows in proportion, because browsers cap how tall a scroll area can be.',
      '`editable` turns it into a grid with one tab stop: arrow keys move between cells, Enter or F2 edits, Escape cancels, Home and End jump along a row. A table that is not editable is read with the usual table commands.',
      'One polite message is announced half a second after changes stop: “Sorted by amount, ascending. 1,240,000 rows”.',
    ],
    related: ['useDataSource', 'DataFilters', 'Pagination', 'useDataViewState'],
  },
  DataFilters: {
    when: 'Give readers one place to refine several columns of the same dataset.',
    group: 'Table',
    entry: 'table',
    does: 'a filter panel for a table',
    description: 'DataFilters is a React panel of per-column filters that shares one view state with DataTable and the charts, so you can place it anywhere on the page.',
    lead: 'The table\'s filter controls as a separate part, so you can place them in a sidebar or above a chart.',
    props: [['data', 'UseDataSource', 'Where the columns come from.'], ['state', 'UseDataViewState', 'The shared view state, from `useDataViewState`.'], ['columns', 'string[]', 'Which columns to offer. Default all.'], ['label', 'string', 'The group\'s legend.'], ['labels', 'Partial<TableLabels>', 'Texts to translate.'], classNames],
    notes: [
      'It reads and writes `state.filters`, so the table, the charts and anything else that takes the same `state` narrow together.',
      'Operators follow the column\'s type: a number is “at least” or “between”, a boolean is “is true”, and so on. Set the types in `useDataSource` so they fit.',
      'It is a `<fieldset>` with a `<legend>`, and every operator and value has its own label.',
    ],
    related: ['DataTable', 'ColumnFilter', 'useDataViewState'],
  },
  ColumnFilter: {
    when: 'Put a filter beside a column when readers know which field they want to narrow down.',
    group: 'Table',
    entry: 'table',
    does: 'one column\'s filter control',
    description: 'ColumnFilter is the single-column filter control used inside DataTable headers and DataFilters: an operator and a value chosen by the column\'s type.',
    lead: 'The control for one column\'s filter. `DataTable` and `DataFilters` are built from it.',
    props: [['column', 'Column', 'The column, from `data.snapshot.columns`. Its type decides the operators.'], ['filter', 'Filter | undefined', 'The current filter on that column.'], ['onChange', '(filter: Omit<Filter, \'column\'> | null) => void', 'Called with the new filter, or `null` to clear.'], ['header', 'string', 'The name shown in the labels.'], ['labels, classNames', '', 'Texts and classes.']],
    notes: [
      'Use it to build your own filter UI: a row of selects, a drawer, a saved-filters menu.',
      'Passing `null` to `onChange` clears the filter. With `state.setColumnFilter(column, filter)` it is one line to wire up.',
    ],
    related: ['DataFilters', 'DataTable'],
  },

  // ---- Charts ----
  BarChart: {
    when: 'Compare categories such as revenue by city, especially when their values are close.',
    group: 'Charts',
    entry: 'charts',
    does: 'bars grouped from a file',
    description: 'BarChart draws bars in SVG from a large file, grouped by a column and totalled in a worker, with a table view and keyboard access to every bar.',
    lead: 'Group a column and measure another: total, average, count, smallest or largest. The engine does the sums, so a million rows draw as fast as a hundred.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['label', 'string', 'The chart\'s name and heading. Required.'], ['groupBy', 'string', 'The column to group on.'], ['measures', '{ column; fn; label? }[]', '`fn` is `count`, `sum`, `mean`, `min` or `max`. Default is a count.'], ['stacked', 'boolean', 'Stack several measures instead of placing them side by side.'], ['limit, sort', 'number, \'value\' | \'key\' | \'none\'', 'How many bars, and the order.'], ['state', 'UseDataViewState', 'Share a view with other charts and the table.'], ['height', 'number', 'In pixels.']],
    notes: [
      'With a `state`, the chart shows rows that match that view, and choosing a bar (click, or Enter on the focused bar; Shift or Ctrl adds more) adds a filter to it, so everything else narrows.',
      'Every chart has a “View <chart> as table” button that swaps the drawing for a real table of the same numbers.',
      'Bars can be reached with Tab and arrow keys, and each says its name and value. Colour is never the only way to tell series apart.',
    ],
    related: ['DonutChart', 'Histogram', 'useDataGroups'],
  },
  DonutChart: {
    when: 'Show a few categories that together make up a meaningful whole.',
    group: 'Charts',
    entry: 'charts',
    does: 'a donut of shares',
    description: 'DonutChart draws a donut of how a column\'s values share a total, computed in a worker, with an Other slice, a table view and keyboard selection.',
    lead: 'How a whole divides: rows by status, revenue by channel.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['label', 'string', 'The chart\'s name. Required.'], ['groupBy', 'string', 'The column to divide by.'], ['measure', '{ column; fn: \'count\' | \'sum\'; label? }', 'What to add up. Default a count of rows.'], ['slices', 'number', 'How many slices before the rest fold into “Other”.'], ['state', 'UseDataViewState', 'Share a view.']],
    notes: [
      'A donut is best for up to five slices. Past the limit the rest fold into “Other”, which keeps small slices from becoming unreadable.',
      'The centre shows the total. Choosing a slice (click, or Enter on the focused one; Shift or Ctrl adds more) filters a shared `state`.',
    ],
    related: ['BarChart', 'StatCard'],
  },
  LineChart: {
    when: 'Compare trends over an ordered sequence such as daily sales.',
    group: 'Charts',
    entry: 'charts',
    does: 'a line over time',
    description: 'LineChart draws a line of a column over a date or number axis from a large file, in time buckets computed by a worker, with range selection.',
    lead: 'A measure over time. Rows are grouped into buckets, so the chart never draws more points than it has pixels.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['label', 'string', 'The chart\'s name. Required.'], ['x', 'string', 'The date or number column for the axis.'], ['y', 'string | string[]', 'The column or columns to plot, up to eight series. They share one scale, so use columns that do.'], ['buckets', 'number', 'How many points. More is finer.'], ['area', 'boolean', 'Fill under the line. `AreaChart` is the same with this on.'], ['state', 'UseDataViewState', 'Choosing a range filters the shared view.']],
    notes: [
      'Choose a range by clicking its two ends, or by typing them in the From and To fields beneath the chart. The range becomes a filter on the shared view. There is no zoom by drag.',
      'Two lines on one axis only work if they are the same kind of number. For different scales use two charts.',
      'The x column must be typed `date` or a number type: say so in the options of `useDataSource`.',
    ],
    related: ['AreaChart', 'Sparkline', 'CandlestickChart'],
  },
  AreaChart: {
    when: 'Emphasize the volume of orders over time when the distance from zero matters.',
    group: 'Charts',
    entry: 'charts',
    does: 'a filled line over time',
    description: 'AreaChart is LineChart with the area under the line filled: a measure over time from a large file, bucketed in a worker, with range selection.',
    lead: 'The same as `LineChart` with the area filled, which suits totals and volumes.',
    props: [['data, label, x, y', '', 'As for `LineChart`.'], ['buckets', 'number', 'How many points.'], ['state', 'UseDataViewState', 'Share a view.']],
    notes: ['Use an area when the amount under the line means something (items sold, load), and a line when only the shape matters.'],
    related: ['LineChart', 'Sparkline'],
  },
  Histogram: {
    when: 'Check where values cluster and whether the distribution has a long tail.',
    group: 'Charts',
    entry: 'charts',
    does: 'a distribution of one column',
    description: 'Histogram draws how values of a number column are spread, counting a large file into bins in a worker, with a range selection and a table view.',
    lead: 'How values spread: many small orders and a few large ones, or an even spread.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['label', 'string', 'The chart\'s name. Required.'], ['column', 'string', 'A number column.'], ['bins', 'number', 'How many bars. Default is chosen for you.'], ['state', 'UseDataViewState', 'Drag a range to filter the shared view.']],
    notes: [
      'Missing and invalid values are counted and reported beneath the chart, not silently dropped.',
      'Choose a bin, or a range of values, to filter everything else to it.',
    ],
    related: ['ScatterChart', 'BarChart', 'useChartData'],
  },
  ScatterChart: {
    when: 'Look for relationships or outliers across two numeric measurements.',
    group: 'Charts',
    entry: 'charts',
    does: 'a scatter of two columns',
    description: 'ScatterChart plots two number columns against each other from a large file, sampling when there are many points and saying so, with keyboard access.',
    lead: 'Two columns plotted against each other, to see whether they move together.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['label', 'string', 'The chart\'s name. Required.'], ['x, y', 'string', 'Two number columns.'], ['limit', 'number', 'The most points to draw. Larger files are sampled, and the chart says so.'], ['state', 'UseDataViewState', 'Share a view.']],
    notes: [
      'The sample is stated beneath the chart (“3,000 of 500,000 points”), so nobody reads a sample as the whole.',
      'Points can be reached from the keyboard, and the table view lists them.',
    ],
    related: ['Histogram', 'LineChart'],
  },
  CandlestickChart: {
    when: 'Show how a price opened, moved and closed during each trading interval.',
    group: 'Charts',
    entry: 'charts',
    does: 'candles for prices over time',
    description: 'CandlestickChart draws open, high, low, close and volume candles per day, week or month from a time-ordered file, in the time zone you name.',
    lead: 'Open, high, low, close and volume, one candle for each day, week or month.',
    props: [['data', 'UseDataSource', 'A source of rows in time order.'], ['label', 'string', 'The chart\'s name. Required.'], ['time, open, high, low, close', 'string', 'The columns. `time` must be typed `date`.'], ['volume', 'string', 'An optional column drawn as bars beneath.'], ['bucket', "'minute' | 'hour' | 'day' | 'week' | 'month' | 'year'", 'One candle per period. Weeks start on Monday.'], ['timeZone', 'string', 'Where a day begins, for example `America/New_York`.']],
    notes: [
      'A candle\'s open is the earliest row\'s open and its close the latest row\'s close in the period, so rows must be in time order.',
      'A falling candle is hollow, so up and down differ by shape as well as colour.',
    ],
    related: ['LineChart', 'useChartData'],
  },
  Sparkline: {
    when: 'Put a compact trend beside a number in a table or summary card.',
    group: 'Charts',
    entry: 'charts',
    does: 'a tiny line for a card or a cell',
    description: 'Sparkline is a tiny React line chart that fits in a card or a table cell, drawn from a large file by a worker, with an accessible name and summary.',
    lead: 'A one-line chart with no axes, small enough for a card, a list item or a table cell.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['x, y', 'string', 'The columns.'], ['label', 'string', 'The accessible name. Required, since there is no heading.'], ['width, height', 'number', 'In pixels.'], ['state', 'UseDataViewState', 'Narrow it, for example to one category.']],
    notes: [
      'Give each sparkline its own `useDataViewState` with a filter to draw one line per category.',
      'It has no visible text, so its label says what it shows and its range: “Books revenue over time”.',
    ],
    related: ['StatCard', 'LineChart'],
  },
  StatCard: {
    when: 'Highlight a single measure at the top of a report.',
    group: 'Charts',
    entry: 'charts',
    does: 'a headline number from a file',
    description: 'StatCard shows one headline number from a large file, a sum, mean, count, minimum or maximum, with an optional trend line, computed in a worker.',
    lead: 'One number that matters, with an optional trend beneath it.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['column', 'string', 'The column to summarise.'], ['fn', "'sum' | 'mean' | 'count' | 'min' | 'max'", 'How. Default `sum`.'], ['title, unit', 'string', 'The heading and a unit shown after the number.'], ['trend', '{ x: string }', 'A date column. Draws a sparkline of the column over it.'], ['state', 'UseDataViewState', 'Follow a shared view.']],
    notes: [
      '`mean` is shown exactly as the engine computes it, with as many decimals as the data gives. For a rounded average, read it with `useDataSummary` and format it yourself.',
      'The number is computed from the matching rows, so with a shared `state` it changes as filters change.',
      'Missing values are not drawn as zeroes. A note says how many rows had no value.',
    ],
    related: ['Sparkline', 'useDataSummary'],
  },

  // ---- Data hooks ----
  useDataSource: {
    when: 'Open local files for a table, a chart or a custom data view.',
    group: 'Data hooks',
    entry: 'data',
    does: 'open files in a worker',
    description: 'useDataSource opens CSV, TSV, NDJSON and JSON files in a Web Worker and returns a source and a live snapshot with progress, columns, types and issues.',
    lead: 'Open a file once and share the result between tables, charts and summaries. A worker reads the rows while the snapshot reports progress and parsing issues.',
    props: [['files', 'File[] | null | undefined', 'The files. `null` means none yet.'], ['options.columns', 'Record<string, ColumnType | ColumnSpec>', 'Types you know: `integer`, `number`, `decimal` (with `scale`), `boolean`, `date`, `text`.'], ['options.idColumn', 'string', 'A column that identifies rows, so selections and edits survive sorting.'], ['options.header, delimiter, format', '', 'Override what is detected.'], ['options.memoryBudget', 'number', 'How much memory the engine may use. A promise about the engine, not the page.'], ['returns', 'UseDataSource', '`{ source, snapshot, switching }`. `snapshot` has `status`, `progress`, `rowCount`, `columns`, `files`, `issues`, `memory`, `revision`.']],
    notes: [
      'Every column starts as `text`. The engine looks at the first rows and puts a `suggestion` on a column, but never applies it: you decide, so a column of zip codes is not quietly turned into numbers.',
      'The snapshot changes while the file is read, so you can show progress and the first rows at once.',
      'Pass `null` or an empty list and nothing starts. Pass new files and the old source is disposed, with the new one reported as `switching`.',
      'The file never leaves the browser: nothing is uploaded.',
    ],
    example: {
      intro: 'Pass the selected files to the hook. Leave invoice IDs as text so leading zeros survive, and declare the amount with two places for cents.',
      code: `import { useState } from 'react';
import { useDataSource } from '@koiwu/react-hooklink-data/react';

export function Invoices() {
  const [files, setFiles] = useState<File[]>([]);
  const { snapshot } = useDataSource(files, {
    columns: { amount: { type: 'decimal', scale: 2 } },
  });
  return <>
    <label>Invoices <input type="file" accept=".csv"
      onChange={e => setFiles(Array.from(e.target.files ?? []))} /></label>
    <p role="status">{snapshot.status} · {snapshot.rowCount} rows</p>
  </>;
}`,
    },
    related: ['DataTable', 'useDataView', 'FileDrop'],
  },
  useDataViewState: {
    when: 'Keep a table and its companion charts in sync as someone changes a filter.',
    group: 'Data hooks',
    entry: 'data',
    does: 'sort, filters, search and page state',
    description: 'useDataViewState holds the sort, filters, search, page and selection for a data view, to share between a DataTable, charts and your own controls.',
    lead: 'The state of a view: what is sorted, filtered and searched, which page, and which rows are picked. Pass it to every part that should agree.',
    props: [['options', '{ pageSize?, sort?, filters?, search? }', 'The starting state.'], ['query', 'Query', 'The current sort, filters and search, ready to pass to the engine.'], ['page, setPage, pageSize, setPageSize', '', 'Paging.'], ['sort, setSort, toggleSort', '', 'Sorting; `toggleSort(column, { additive })` for header clicks.'], ['filters, setFilters, setColumnFilter', '', 'Filters.'], ['search, setSearch, reset', '', 'Search, and a reset of everything.'], ['selection, toggleSelected, selectAll, clearSelection', '', 'Picking rows, including “all matching”.']],
    notes: [
      'It is plain state with no data in it. Charts, the table and `DataFilters` read `state.query` and write filters, so one hook lets them all narrow together.',
      '`selection.all` means every row that matches is selected, even those never loaded: the engine counts them.',
    ],
    related: ['DataTable', 'DataFilters', 'useSavedView'],
  },
  useDataView: {
    when: 'Build a custom list that only needs the currently visible rows.',
    group: 'Data hooks',
    entry: 'data',
    does: 'a window of rows from a query',
    description: 'useDataView reads a window of rows from a data source for a query, sorted, filtered and searched in a worker, for building your own list or table.',
    lead: 'Rows on demand. Ask for a window (offset and limit) and a query, and get those rows and the total.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['query', 'Query', '`{ sort, filters, search }`. Keep it stable (memoise it) or the hook will ask again.'], ['page', '{ offset, limit, columns? }', 'Which rows, and optionally only some columns.'], ['returns', 'UseDataView', '`rows`, `total`, `columns`, `loading`, `stale`, `partial`, `error`.']],
    notes: [
      'Each row is `{ id, row, cells }`: `cells` is text, in the order of `columns`. Nothing is rounded or reformatted.',
      '`loading` and `stale` tell you a new answer is on its way, so you can dim the old rows instead of flashing empty.',
      '`partial` is true while the file is still being read: the rows come from its beginning only.',
    ],
    related: ['DataTable', 'useDataViewState', 'useDataSource'],
  },
  useDataSummary: {
    when: 'Inspect one column for missing values or summarize its range.',
    group: 'Data hooks',
    entry: 'data',
    does: 'statistics for one column',
    description: 'useDataSummary returns count, missing, invalid, minimum, maximum, mean, sum and distinct values for one column of a data source, for any query, in a worker.',
    lead: 'The numbers for one column: how many values, how many are missing, the smallest, the largest, the mean and the sum.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['column', 'string | null', 'Which column. `null` waits.'], ['query', 'Query', 'Only these rows. Default all.'], ['options.unique', 'boolean', 'Also count distinct values. It costs more.'], ['returns', 'UseDataSummary', '`stats`, `loading`, `stale`, `error`.']],
    notes: [
      'Sums are exact for integers and decimals, and compensated for floating-point numbers.',
      'Values come back as text (`"1090236.91"`), so large and precise numbers are not damaged on the way.',
      'For several columns at once use `useDataSummaries`: one pass over the file instead of many.',
    ],
    related: ['useDataSummaries', 'StatCard'],
  },
  useDataSummaries: {
    when: 'Populate several summary cards from different columns of one dataset.',
    group: 'Data hooks',
    entry: 'data',
    does: 'statistics for several columns',
    description: 'useDataSummaries returns statistics for up to 100 columns of a data source in one pass: count, missing, minimum, maximum, mean, sum and distinct values.',
    lead: 'Statistics for many columns at once, from a single pass over the file.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['columns', 'string[]', 'Up to 100 columns. Default the first 100.'], ['query', 'Query', 'Only these rows.'], ['options.unique', 'boolean', 'Count distinct values too.'], ['returns', '{ stats, loading, stale, error }', '`stats` is a record from column key to its numbers.']],
    notes: ['Use it for a profile of a file: show a row of numbers for each column the moment a file opens.', 'Narrowing the `query` recomputes the numbers for just those rows.'],
    related: ['useDataSummary', 'useDataGroups'],
  },
  useDataGroups: {
    when: 'Compare summaries across categories such as regions or departments.',
    group: 'Data hooks',
    entry: 'data',
    does: 'group by and measure',
    description: 'useDataGroups groups a data source by a column and measures others with count, sum, mean, minimum and maximum, in a worker, for any query.',
    lead: 'A group-by: one result per distinct value of a column, with totals of other columns.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['spec', '{ groupBy, measures?, limit? }', '`measures` are `{ column, fn }` with `fn` of `count`, `sum`, `mean`, `min` or `max`. Memoise the object.'], ['query', 'Query', 'Only these rows.'], ['returns', '{ groups, truncated, loading, stale, error }', 'Each group has `key`, `count` and `values`, in the order of `measures`.']],
    notes: ['`BarChart` and `DonutChart` are built on this. Use it directly for a leaderboard, a pivot or a list of top customers.', '`truncated` says there were more groups than `limit`.'],
    related: ['BarChart', 'useDataSummaries'],
  },
  useChartData: {
    when: 'Prepare a series for a custom chart from an open data source.',
    group: 'Data hooks',
    entry: 'data',
    does: 'numbers for one chart',
    description: 'useChartData returns the data for a series, histogram, scatter or candlestick chart from a data source, computed in a worker, for drawing with your own library.',
    lead: 'The numbers behind a chart, without drawing one. Feed them to any chart library.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['spec', 'ChartSpec | null', 'One of `{ kind: \'series\', x, y, buckets }`, `{ kind: \'histogram\', column, bins }`, `{ kind: \'scatter\', x, y, limit }` or `{ kind: \'ohlc\', time, open, high, low, close, volume?, bucket, timeZone }`. Memoise it.'], ['query', 'Query', 'Only these rows.'], ['returns', '{ chart, loading, stale, error }', '`chart` has a `kind` and the numbers for it.']],
    notes: ['The chart components of the UI package are built on this hook, so what they draw is exactly what you get.', 'A series has `points` (`x`, `y`, `bucket`) and the `buckets` with their ranges.'],
    related: ['useChartDataSet', 'LineChart', 'Histogram'],
  },
  useChartDataSet: {
    when: 'Build several charts together when they share the same source.',
    group: 'Data hooks',
    entry: 'data',
    does: 'numbers for several charts at once',
    description: 'useChartDataSet returns the data for several chart specs from one data source in a single pass, for dashboards with many charts on one file.',
    lead: 'Like `useChartData`, but for a list of charts, read together in one pass.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['specs', 'ChartSpec[]', 'The charts. Memoise the array.'], ['query', 'Query', 'Only these rows.'], ['returns', '{ charts, loading, stale, error }', '`charts` is in the order of `specs`.']],
    notes: ['A dashboard of eight charts over a large file reads it once, not eight times.'],
    related: ['useChartData', 'useDataGroups'],
  },
  useSavedView: {
    when: 'Restore the filters and sorting someone chose on an earlier visit.',
    group: 'Data hooks',
    entry: 'data',
    does: 'remember a table\'s view',
    description: 'useSavedView saves and restores a data view\'s sort, filters, search and page size under a key, in localStorage or your own storage, by hand or automatically.',
    lead: 'Remembers how someone had the table set up, so it is the same when they come back.',
    props: [['state', 'UseDataViewState', 'The view to save.'], ['options.key', 'string', 'Where to keep it.'], ['options.storage', 'ViewStorage | null', 'Default `localStorage`. Pass your own, or `null` to disable.'], ['options.filterColumns', 'string[]', 'Only keep filters on these columns.'], ['options.search', 'boolean', 'Keep the search text.'], ['options.autoSave', 'number | false', 'Save this many milliseconds after each change.'], ['returns', '{ saved, save, restore, clear }', 'Call them from buttons.']],
    notes: [
      'Restore only after the file has been opened, so the filters refer to columns that exist.',
      'Do not save a search or filter that holds private data unless the storage is private to the person.',
    ],
    related: ['useDataViewState', 'DataTable'],
  },
  useDataHistory: {
    when: 'Offer undo and redo while people edit a dataset.',
    group: 'Data hooks',
    entry: 'data',
    does: 'edits with undo and redo',
    description: 'useDataHistory applies edits to a data source as checked patches and gives undo and redo, kept by the engine and never written to the original file.',
    lead: 'Edit cells and undo them. The edits are kept by the engine as patches; the file on disk is never changed.',
    props: [['data', 'UseDataSource', 'From `useDataSource`.'], ['returns', '{ count, canUndo, canRedo, busy, apply, undo, redo }', '`apply(patches)` takes `{ row, column, value, expected? }`.']],
    notes: [
      '`expected` makes an edit safe: if the cell is no longer what you thought, the patch is refused instead of overwriting someone else\'s change.',
      'Export the edited data with the table\'s Export button, or from `data.source.export`.',
      '`DataTable` with `editable` uses this hook for its undo and redo.',
    ],
    related: ['DataTable', 'useDataSource'],
  },
  ...aiComponentDocs,
} satisfies Record<string, ComponentDoc>;

export type ComponentName = keyof typeof componentDocs;
export const componentNames = Object.keys(componentDocs) as ComponentName[];
export const isComponentName = (value: string): value is ComponentName => Object.hasOwn(componentDocs, value);

export const componentGroups: Group[] = ['Form fields', 'Choices', 'Form parts', 'Feedback and navigation', 'Table', 'Charts', 'Data hooks', 'Chat and streaming', 'Tools, data and forms'];

/** The groups of the AI package, in the order its sidebar shows them. */
export const aiGroups: Group[] = ['Chat and streaming', 'Tools, data and forms'];

/** Shared by the reference template and the agent-facing Markdown. */
export function componentImport(name: ComponentName) {
  const doc = componentDocs[name];
  const { from } = importPaths[doc.entry];
  const styles = stylesFor(doc.entry);
  return [`import { ${name} } from '${from}';`, ...styles.map((file) => `import '${file}';`)].join('\n');
}
