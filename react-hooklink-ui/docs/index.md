<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# @koiwu/react-hooklink-ui docs

> Accessible React form components, a data table for very large files, and charts, with one plain stylesheet per entry.

These pages ship in the package, so they match the installed version. Paths are relative to `node_modules/@koiwu/react-hooklink-ui/docs/`.

Search [api.md](api.md) for one export and its named types, or use `get_signature`.

## Start here

- [AGENTS.md](../AGENTS.md): read first. What the package is for, imports, rules that prevent wrong results, and how to check your work.
- [@koiwu/react-hooklink-ui API](api.md): Search for the export name, then its named types.
- [Names and words](names-and-words.md): What the controls are called by default, how to change a word, and what is left to you.
- [Getting started](getting-started.md): What the package is, how to install it, and a first form.
- [Styling and the stylesheets](styling.md): Each entry has its own stylesheet.

## Recipes

- [Payments with typed validation](payments.md): Use decimal strings throughout.
- [Search a CSV file](browse.md): The CSV needs headers `category` and `amount`.
- [Linked table, chart and exact total](linked-view.md): Pass a CSV with headers `category,amount` and two-place USD amounts.

## Forms

- [Form components](components.md): Every component takes `label`, and most take `hint` (help read with the control), `error` (a message you supply; bound components show the form's own), `required`, `disabled`, `className` and `classNames`.
- [Bound to a form, or not](components/bound-to-a-form-or-not.md): Your own `onChange`, `onBlur` and other handlers keep working when a component is bound: yours run after the form's.
- [StateSwitch](components/stateswitch.md): A switch with more than two states, for a setting such as Off / Auto / On.
- [Numbers and money](components/numbers-and-money.md): NumberField, and CurrencyField, which holds the amount as a decimal string.
- [Dates](components/dates.md): `DateField` is the browser's own picker (`type` is `date`, `datetime-local`, `time`, `month` or `week`), so it brings the phone's date wheel and the browser's keyboard support.
- [Search](components/search.md): `SearchField` is an `<input type="search">`.
- [Combobox](components/combobox.md): A text input with a list of options that narrows as the person types, following the ARIA combobox pattern.
- [FileDrop](components/filedrop.md): A real `<button>` (always there, so nobody has to drag) next to an area that takes dropped files.
- [Slider](components/slider.md): A native range input with the number shown beside it.
- [Progress, loading, steps and pages](components/progress-loading-steps-and-pages.md): ProgressBar, Skeleton, Steps and Pagination.
- [Tooltip](components/tooltip.md): A short description shown on hover and on focus.
- [Errors](components/errors.md): A bound component shows the form's message under the control, in a `<p aria-live="polite">` that is always in the page, so a message that appears is announced.

## Data table and charts

- [Data table](table.md): `DataTable` shows the rows of a CSV, JSON or NDJSON file of any size, using the engine in `@koiwu/react-hooklink-data`.
- [Charts](charts.md): Eight charts, a stat card and a shared view that links them to the table.

## Guides

- [Accessibility](accessibility.md): What is built in, what it is tested with and what is left to your page, and what each part costs in size.
