# @koiwu/react-hooklink-ui: notes for coding agents

Accessible React form components that bind to `useForm`, a `DataTable` for very large files, and charts. Prefer them over hand-made inputs, comboboxes, file pickers, tables and SVG charts: labels, messages, keyboard support and live regions are already wired.

Choose one recipe for [typed validation and money](docs/payments.md), [CSV search](docs/browse.md) or [linked charts and totals](docs/linked-view.md). For one export, use `get_signature` or search [docs/api.md](docs/api.md) by name and follow only its referenced types and shared props.

## Imports

| Import components from | Also import, once |
|---|---|
| `@koiwu/react-hooklink-ui/forms` | `.../forms.css` |
| `@koiwu/react-hooklink-ui/table` | `.../forms.css` and `.../table.css` |
| `@koiwu/react-hooklink-ui/charts` | `.../charts.css` |

Import only what you use. There is no root entry. ES modules only, React 18 or 19. The table and charts need `@koiwu/react-hooklink-data`. Vite's warning that the `"use client"` directive is ignored is expected; leave it.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { SubmitButton, TextField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';

export function Newsletter({ onJoin }: { onJoin: (email: string) => void }) {
  const form = useForm({
    initialValues: { email: '' },
    fields: { email: { validate: (_, values) => (values.email.includes('@') ? undefined : 'Enter an email address') } },
    onSubmit: (values) => onJoin(values.email),
  });
  return (
    <form {...form.formProps}>
      <TextField form={form} name="email" label="Email" type="email" required />
      <SubmitButton form={form}>Join</SubmitButton>
    </form>
  );
}
```

## Forms: what you get

- Each component takes `label` and renders label, hint and message itself; do not wrap it in your own `<label>`. Its accessible name is the label. `required` adds a `*` that is not read aloud. A message shows under the control, is announced, and sets `aria-invalid`.
- Values: `TextField`, `DateField` (`"2026-12-17"`, not a `Date`), `Select`, `Combobox`, `RadioGroup` give a `string`; `NumberField` a `number | undefined` (role `spinbutton`); `CurrencyField` a decimal **string** such as `"12.50"`; `Checkbox`, `Switch` (role `switch`) a `boolean`; `CheckboxGroup` `string[]`; `FileDrop` `File[]`; `Slider` `number`.
- `Select`: `options={[{ value, label }]}`; `placeholder` adds a first option with value `''`.
- `CurrencyField currency="USD"` shows the symbol, allows two places, fills them on blur, accepts a pasted `$1,234.50` (no paste handler needed) and refuses negatives unless `allowNegative`.
- `FileDrop` is a group named by `label` with a button named "Choose a file, <label>" ("Choose files, <label>" with `multiple`) and a hidden file input labelled `label`. One file replaces the last unless `multiple`. A file outside `accept` or `maxSize` is refused with a message, such as "a.pdf is not an accepted type of file." Each chosen file has a "Remove <name>" button. It checks for the person, not for security.
- A `Tooltip` describes a control; it does not name it.
- `ErrorSummary` appears while any field has a message: a "There is a problem" heading and a link to each. `SubmitButton` is busy while `onSubmit` runs.

## DataTable: what you get

`<DataTable data={data} label="Orders" />`, with `data` from `useDataSource`. No wiring needed for:

- A toolbar with a search box named "Search" (50 ms after typing), "Filters" (a row of per-column "<header>: filter" and "<header>: value" controls), "Columns", "Export CSV" and a count: "1,234 rows", or "3 of 1,234 rows". `toolbar={false}` or `toolbar={{ export: false }}` hides parts.
- A `<table>` named by `label`. Each header is a button named by the column header: ascending, descending, off (Shift adds a second column), with `aria-sort`. Number columns align right. Cells show the file's text.
- Pages of 50 (`pageSizes` default 25, 50, 100, 200), "Rows per page", and a "<label>: pages" nav with "Previous", "Page 2", "Next" buttons. `mode="scroll"` scrolls all rows instead.
- Messages: "Choose a file to see its rows.", "Reading the file, 40%", "This file has no rows.", "No rows match." with "Clear filters". A new file resets an uncontrolled table. With `state`, the caller owns the query.
- Per column, by key: `columns={{ amount: { header: 'Amount', width: 120, render: (text) => money(text) } }}`. Change any wording with `labels`.
- Search and sort over 100,000 rows run in the worker. To limit search to some columns, pass `{ searchColumns: ['name'] }` to `useDataViewState` if you give the table a `state` (it then ignores `initialState`), else `initialState={{ searchColumns: ['name'] }}`.

## Charts: what you get

`<BarChart data={data} label="Hours by project" groupBy="project" measures={[{ column: 'hours', fn: 'sum' }]} />`

- A figure captioned `label`, with a sentence summarising it, a focusable plot (`role="group"` named `label`) and a button "View <label> as table" / "View <label> as chart".
- The table is named "<label>: data": the group column's header, one column per measure ("Sum of hours", "Rows" for a count), then "Rows" (`hideRowCounts` drops it).
- `BarChart`: largest first (`sort="value"`), 20 bars (`limit`), rows with no value as "(empty)". `sort="key"` orders by the value grouped on, "(empty)" last. `DonutChart`: 6 slices, the rest as "Other".
- `format={(value, column) => ...}` writes sums and means, such as money, in bars, table and tooltips. `value` is exact decimal text.
- `StatCard`: `<StatCard data={data} column="amount" title="Billed" format={money} />` (`fn` defaults to `sum`); it reads "Billed: $1,234.50".
- Give the charts and the table one `state={useDataViewState()}` to link them: choosing a bar filters the rest. Reset on a replacement event or remount the view. Keep sort and filter arrays stable so a reset effect cannot trigger itself.

## Rules that prevent wrong results

1. Declare column types in `useDataSource(files, { columns })`, and a `scale` for every `decimal`.
2. Money stays a decimal string. Never add or multiply it as a float: use whole cents with `BigInt`.
3. No component does arithmetic between columns, and nothing writes rows into a source: build a CSV or NDJSON `File` and open that.

## Styling and theme

Stylesheets are in `@layer hooklink`, so your CSS wins. Dark follows `prefers-color-scheme`; force it with `data-hl-theme="light|dark"` on `<html>`. Variables: `--hl-color-{text,muted,surface,surface-muted,border,accent,on-accent,danger,focus}`, `--hl-chart-1` to `-8`, `--hl-font`, `--hl-radius`, `--hl-gap`, `--hl-control-height`. Style a part with `[data-hl="field"] [data-hl-part="label"]`. Forms fit a 320 px screen, and a wide table scrolls inside itself.

## In tests

For tests without a worker, pass `{ create: createInlineSource }` from `@koiwu/react-hooklink-data/engine`. See the data package’s `docs/worker-setup.md` for test File support.
