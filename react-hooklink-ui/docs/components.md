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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function Checkbox<T extends object>(props: CheckboxProps<T>): react.JSX.Element

function CheckboxGroup<T extends object>(props: CheckboxGroupProps<T>): ReactNode

function DateField<T extends object>({ type, ...props }: DateFieldProps<T>): react.JSX.Element

function Field({ label, hint, error, required, disabled, readOnly, id, errorId, labelId: givenLabelId, kind, inline, className, classNames, children, }: FieldProps): react.JSX.Element

function PasswordField<T extends object>({ showLabel, classNames, ...props }: PasswordFieldProps<T>): ReactNode

function RadioGroup<T extends object>(props: RadioGroupProps<T>): ReactNode

function Select<T extends object>(props: SelectProps<T>): ReactNode

const STATE_SWITCH_MAX = 7

function StateSwitch<T extends object>(props: StateSwitchProps<T>): ReactNode

function Switch<T extends object>(props: SwitchProps<T>): react.JSX.Element

function TextArea<T extends object>(props: TextAreaProps<T>): ReactNode

function TextField<T extends object>({ type, ...props }: TextFieldProps<T>): react.JSX.Element

type CheckboxProps<T extends object> = FieldChrome & Binding<T> & Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size'> & {
    /** Neither on nor off, as for a "select all" that covers some items. The browser and screen readers report it as mixed. */
    indeterminate?: boolean;
    classNames?: ClassNames<CheckboxPart>;
}

type CheckboxGroupProps<T extends object> = ChoiceBase & Binding<T> & {
    options: readonly Option[];
    value?: readonly string[];
    defaultValue?: readonly string[];
    onValueChange?: (value: string[]) => void;
    classNames?: ClassNames<CheckboxGroupPart>;
}

type DateFieldProps<T extends object> = Omit<TextFieldProps<T>, 'type' | 'min' | 'max'> & {
    /** Which native picker. Default: `'date'`. */
    type?: 'date' | 'datetime-local' | 'time' | 'month' | 'week';
    /** The earliest value, in the format the value has: `2026-01-31` for a date. */
    min?: string;
    max?: string;
}

interface FieldProps {
    label: ReactNode;
    /** Help that is read with the control. */
    hint?: ReactNode;
    /** The message to show. Leave it out when the value is fine. */
    error?: ReactNode;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    /** The `id` for the control. Default: made for you. */
    id?: string;
    /** The `id` for the message, when something else already refers to it. */
    errorId?: string;
    /** The `id` for the label, when something else (a list of options) is named by it. */
    labelId?: string;
    /**
     * `'control'` (default) labels one control with a `<label>`. `'radiogroup'` and `'group'` label
     * several controls: a `radiogroup` can say it is invalid, a `group` is a `fieldset`.
     */
    kind?: 'control' | 'radiogroup' | 'group';
    /** Put the label beside the control, as for a checkbox. */
    inline?: boolean;
    className?: string;
    classNames?: ClassNames<FieldPart>;
    children: (control: Control) => ReactNode;
}

type PasswordFieldProps<T extends object> = Omit<TextFieldProps<T>, 'type'> & {
    /** The name of the button that shows the password. Default: "Show password". */
    showLabel?: string;
}

type RadioGroupProps<T extends object> = ChoiceBase & Binding<T> & {
    options: readonly Option[];
    /** The selected value, for use without a form. */
    value?: string;
    defaultValue?: string;
    onValueChange?: (value: string) => void;
    classNames?: ClassNames<RadioGroupPart>;
}

type SelectProps<T extends object> = FieldChrome & Binding<T> & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'form' | 'name' | 'size' | 'multiple' | 'children'> & {
    options: readonly Option[];
    /** A first, empty option that asks for a choice, such as "Choose a country". */
    placeholder?: string;
    classNames?: ClassNames<SelectPart>;
}

type StateSwitchProps<T extends object> = Omit<RadioGroupProps<T>, 'classNames'> & {
    classNames?: ClassNames<StateSwitchPart>;
}

type SwitchProps<T extends object> = Omit<CheckboxProps<T>, 'classNames' | 'indeterminate'> & {
    classNames?: ClassNames<SwitchPart>;
}

type TextAreaProps<T extends object> = FieldChrome & Binding<T> & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'form' | 'name'> & {
    classNames?: ClassNames<FieldPart | 'textarea'>;
}

type TextFieldProps<T extends object> = FieldChrome & Binding<T> & Omit<InputHTMLAttributes<HTMLInputElement>, 'form' | 'name' | 'type' | 'size'> & {
    type?: 'text' | 'email' | 'tel' | 'url' | 'search' | 'password';
    classNames?: ClassNames<TextFieldPart>;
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

type CheckboxPart = FieldPart | 'input'

interface Option {
    value: string;
    label: ReactNode;
    disabled?: boolean;
}

type CheckboxGroupPart = FieldPart | 'option' | 'input' | 'text'

type FieldPart = 'root' | 'label' | 'required' | 'control' | 'hint' | 'error'

interface Control {
    id: string;
    'aria-describedby'?: string;
    'aria-invalid'?: true;
    required?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
}

type RadioGroupPart = FieldPart | 'option' | 'input' | 'text'

type SelectPart = FieldPart | 'select' | 'option'

type StateSwitchPart = 'root' | 'label' | 'required' | 'control' | 'hint' | 'error' | 'option' | 'input' | 'text' | 'track' | 'thumb'

type SwitchPart = CheckboxPart | 'track' | 'thumb'

type TextFieldPart = FieldPart | 'input'
```
