# @koiwu/react-hooklink-ui: notes for coding agents

Accessible React form components that bind to `useForm` from `@koiwu/react-hooklink`, a `DataTable` for very large files, and charts, both fed by `@koiwu/react-hooklink-data`. Plain HTML elements and one stylesheet per entry, in `@layer hooklink` so your own CSS wins. Prefer these components over hand-made inputs, switches, comboboxes, file pickers, tables and SVG charts: labels, messages, keyboard support and live regions are already wired.

These files ship with the package and describe the installed version, in `node_modules/@koiwu/react-hooklink-ui/`:

- `docs/index.md`: every page, one line each.
- `docs/components.md`: the table of every form component and what value it holds; `docs/components/<topic>.md` for the details.
- `docs/table.md`, `docs/charts.md`, `docs/styling.md`, `docs/accessibility.md`.
- `docs/names-and-words.md`: what each control is called by default, the words to replace, and what is not provided.
- `docs/spec.json`: every export with every prop, in one file. Each component page ends with its props too. Read these, not the built `.js`.
- `dist/forms.d.ts`, `dist/table.d.ts`, `dist/charts.d.ts`: the declarations.

The hooks package has its own `node_modules/@koiwu/react-hooklink/AGENTS.md`, and the data engine `node_modules/@koiwu/react-hooklink-data/AGENTS.md`.

Import only what you use. Hooklink is ES modules and only its CSS files are side effects, so bundlers drop the rest.

For AI features (questions about data, streamed text for screen readers, tool approval) see `@koiwu/react-hooklink-ai`; `npx -p @koiwu/react-hooklink-ai hooklink-mcp` serves these docs over MCP.

Vite warns that the module level directive "use client" is ignored, once for each entry you import. That is expected: the directive is there for Next.js. Leave it.

## Looking things up

If the Hooklink MCP server is connected, ask it before reading built files or whole docs folders: `get_signature` for
exact props and options, `get_page` for usage, `search_docs` for how pieces fit, `check_snippet` for known traps.
Skip what you already know. Without it, the docs pages and `docs/spec.json` hold the same.

## Imports and the stylesheet each entry needs

| Import components from | Also import, once (for example in your root component) |
|---|---|
| `@koiwu/react-hooklink-ui/forms` | `@koiwu/react-hooklink-ui/forms.css` |
| `@koiwu/react-hooklink-ui/table` | `@koiwu/react-hooklink-ui/forms.css` and `@koiwu/react-hooklink-ui/table.css` |
| `@koiwu/react-hooklink-ui/charts` | `@koiwu/react-hooklink-ui/charts.css` |

There is no root entry: `import { TextField } from '@koiwu/react-hooklink-ui'` fails. Without the stylesheet the components work but are unstyled. ES modules only, React 18 or 19. The table and charts also need `@koiwu/react-hooklink-data` installed.

```tsx
import { useForm } from '@koiwu/react-hooklink';
import { SubmitButton, TextField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css';

export function Newsletter({ onJoin }: { onJoin: (email: string) => void }) {
  const form = useForm({
    initialValues: { email: '' },
    fields: { email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') } },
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

## Pick the component

| Job | Component | Value |
|---|---|---|
| Text, email, URL, phone | `TextField` (`PasswordField`, `TextArea`, `SearchField`) | `string` |
| A whole or decimal number | `NumberField` | `number \| undefined` |
| Money | `CurrencyField` | a decimal **string**, such as `"12.50"` |
| A date or time | `DateField` | the browser's string, such as `"2026-12-17"`, not a `Date` |
| One of a few | `Select`, `RadioGroup` | `string` |
| One of many, type to narrow | `Combobox` | `string` |
| On/off | `Switch` (`role="switch"`), `Checkbox` | `boolean` |
| Off / Auto / On (2 to 7 states) | `StateSwitch` | `string` |
| Several of several | `CheckboxGroup` | `string[]` |
| Files, by button or drop, with limits | `FileDrop` | `File[]` |
| A range | `Slider` | `number` |
| Submit, busy while submitting | `SubmitButton` | |
| The list of problems after a failed submit, with links | `ErrorSummary` | |
| Your own control with a label, hint and message | `Field` | |
| Rows of a large CSV or JSON file | `DataTable` (`DataFilters` for filters elsewhere) | |
| Bar, donut, line, area, histogram, scatter, candlestick, sparkline, stat | `BarChart`, `DonutChart`, `LineChart`, `AreaChart`, `Histogram`, `ScatterChart`, `CandlestickChart`, `Sparkline`, `StatCard` | |

## Rules that prevent wrong results

1. **Bind to the form** with `form={form} name="path"`; `name` is type checked against the form's values. The component then reads, writes and validates the field and shows its message. Without `form`, it is a plain controlled or uncontrolled input (`value` and `onChange`, or `onValueChange` where the docs say so).
2. **Every component takes `label`.** Do not wrap it in your own `<label>`; it renders the label, hint and message and ties them to the control.
3. **Money is a decimal string.** `CurrencyField` never gives you a float. Keep the string, or send it to the server as it is. It already accepts a pasted `$1,234.50`: do not add your own paste handler. Show sums in charts and `StatCard` with their `format` prop.
4. **`FileDrop` checks files for the person, not for security.** Check type and size again on the server. With `multiple`, new files are added to the list.
5. **Data table and charts:** pass `data` from `useDataSource` and a `label`. To link charts and the table, give them all the same `useDataViewState()`. If you pass your own `state`, call `state.reset()` when you open another file.
6. **Declare column types** in `useDataSource(files, { columns })`, and for a `decimal` declare its `scale`. See the data package's `AGENTS.md`.
7. **Tooltips describe, they do not name.** A control still needs its own name, and a touch screen may not show a tooltip in time, or at all.

## Check your work

- Type check with `strict`: a wrong `name` is a compile error.
- In jsdom tests: the table and charts need the data engine in the test's thread, `useDataSource(files, { create: createInlineSource })` with `createInlineSource` from `@koiwu/react-hooklink-data/engine`, and the `File` objects need `stream()` (use `File` from `node:buffer` if jsdom's lacks it).
- Query by role and name: switches are `role="switch"`, selects `combobox`, `Combobox` is `combobox` with a `listbox`.
