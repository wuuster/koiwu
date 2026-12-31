# Changelog

## 0.2.3

- New chart label `partial`, for the note that groups were left out. A custom `truncated` label could only say that 0 were.
- Fixed: a donut chart with more than 1,000 groups showed the total and shares of the first 1,000 as if they were of all. It now says some groups are not shown, and gives neither.
- Fixed: two pasted spreadsheet cells could be read as one amount in a currency field.
- Fixed: a `StatCard` low or high written with `+` or spaces lost digits.
- Needs `@koiwu/react-hooklink-data` 0.2.3 or a later 0.2: older versions could leave the largest group out of a limited chart.
- Smaller install: no source maps and no changelog in the package, and `docs/spec.json` has one export per line.
- Fixed: `BarChart` drew and wrote a group with no value as 0. It has no bar and is written "–".
- Fixed: a tooltip with a long label ran off a narrow chart.
- Charts: `BarChart` and `DonutChart` keep the largest groups when there are more than the limit, not the first in the file; bars that tie go by name. The table button is "View <label> as table" and no longer also a pressed toggle; style it by `[data-active]`. `labels.viewAsTable` and `viewAsChart` also take a function of the label.
- `FileDrop`: the button is named "Choose a file, <label>", so a query for the exact words "Choose a file" no longer matches.
- `DataTable`: `searchDelay`, 50 ms by default (the search box waited 300 ms).
- Long hints and messages wrap on narrow screens.
- `"use client"` only on the entry files: Vite warns three times instead of five, and `AGENTS.md` says the rest are expected.
- Docs: a new `docs/api.md` has every component and prop on a line each, inherited ones too, and a names and words page is new. `AGENTS.md` says what the components render, so a coding agent has no need of the built files.
- Fixed: charts sorted the engine's groups again, so `sort="key"` put 10 before 2 and the group with no value first. They keep the engine's order: by the column's type, with no value last.
- `FileDrop`: the file input carries the field's label, so the file field is found by that name. The button keeps its name.
- Fixed: `BarChart`, `DonutChart` and `StatCard` wrote large sums through floating point. They now write the engine's exact digits.
- Fixed: a stacked `BarChart` drew values below zero to the right. They now run left from zero.
- Fixed: a bar for a value far smaller than the largest was too thin to see.
- Fixed: `CurrencyField` ignored a pasted or filled-in amount with a currency symbol or thousands separators.
- `format` on `BarChart`, `DonutChart` and `StatCard`; `onChoose` on `BarChart` and `DonutChart`; `hideRowCounts` on `BarChart`; `tableLabel` on charts.
- `DataTable` takes `emptyState`.

## 0.2.2

- `docs/spec.json`, for coding tools: every export with its import path, signature, summary and a complete example that is type-checked and loaded on a server, plus its traps, review notes, server rendering, React Native and sensitive-data marks. No code changes. Components also give their role and keyboard behaviour.

## 0.2.1

- The README and `AGENTS.md` say what bundlers can drop, and point to `@koiwu/react-hooklink-ai`; keywords for tree shaking.

## 0.2.0

Docs for coding agents now ship inside the package. No component changes.

- `AGENTS.md`: a short guide for agents: the entry points and the stylesheet each one needs, which component fits which job and what value it holds, the rules that prevent wrong results, and how to test the table and charts in jsdom.
- `docs/`: `index.md` lists every page. The pages are made from this README (components, data table, charts, styling, accessibility), so the two always agree.
- Each component's doc comment links to its page.
- The README's styling section starts with a table of which stylesheet each entry needs: the table needs `forms.css` as well as `table.css`.
- The data package can be 0.1 or 0.2.
- Install has a new part, "With a coding agent": the one line to add to your app's own `AGENTS.md` so an agent reads these docs first. In the 1.3 evals, that line is what cut Claude Code's cost per task (12 to 15%); the bundled docs alone were within noise.

## 0.1.0

Fifth review round (HL-129): the written summary of a histogram of large whole numbers or decimals names its lowest and highest value exactly.

Fourth review round (HL-113, HL-120, HL-121): ticks over numbers at 2^53 end (the counter that stepped through them stopped changing),
a time axis over numbers too far from zero for its step to change them ends, a value axis whose rounded end would pass the largest number
stays on the data's own end, and histogram edges that are different numbers but rounded (whole numbers past 2^53) are named by the engine's exact digits.

Third review round (HL-103, HL-105, HL-112): axis ticks always end, for any numbers, however large or close together (HL-103);
every histogram bar is inside the plot, also when each bin is one value (HL-105); a candlestick's date labels are no longer
cut off at its default height, and every chart draws to the height its frame gave it; a first click of a range is forgotten
when a chart's data changes, instead of coming back when the query goes back (HL-112). Scales work for numbers whose distance
does not fit in a number, and histogram bins whose edges are the same number to a double (whole numbers past 2^53) are drawn in
equal slots and named by the engine's exact text.

Second review round (HL-97 to HL-102): an edit open in the table is bound to its file, row and column and is dropped when
any of them, or the question, changes (HL-97); the table forgets its place and chosen rows when another file is opened;
histogram bins choose exactly the rows they counted (HL-99); a value taken from a chart is never rounded past itself.

Fixed after an independent review (HL-79 to HL-96): choosing a histogram bin selects exactly the rows it counted (a bin
holds its lower edge, not its upper; the last holds both); a range chosen on candles uses their real instants in the
chart's time zone; the first click of a two-click range is forgotten when the chart's data changes. The per-chart size
budget is 6.25 KB gzipped (it was 6 KB).

The first version. 24 components for `@koiwu/react-hooklink` 1.2, with a stylesheet in `@layer hooklink`:

- **Text and numbers:** `TextField`, `PasswordField`, `TextArea`, `SearchField`, `NumberField`, `CurrencyField`
  (the amount is a decimal string), `DateField` (the value is the browser's text, not a `Date`).
- **Choices:** `Select`, `Combobox`, `Checkbox`, `CheckboxGroup`, `RadioGroup`, `Switch`, `StateSwitch` (2 to 7 states),
  `Slider`.
- **Files:** `FileDrop`, with a button beside the drop area.
- **Form chrome:** `SubmitButton`, `ErrorSummary`, `Field`.
- **Display and navigation:** `Steps`, `ProgressBar`, `Pagination`, `Skeleton`, `Tooltip`.

- **Data table** (`@koiwu/react-hooklink-ui/table`, with `table.css`; needs `@koiwu/react-hooklink-data`): `DataTable` and
  `DataFilters`. Pages or scrolling through files of any size (the scroll bar is scaled above about 250,000 rows),
  sort by several columns, filter by column, search, show, hide, resize and pin columns, choose rows (all rows a filter
  matches, kept as "all except these"), edit cells with checks for the column's type and your own rules, undo and redo,
  copy and export, and states for no file, reading, no rows, no matches, left-out records and errors. A plain
  `<table>` that becomes an ARIA grid only when `editable`. Changes are announced once, after they settle.

- **Charts** (`@koiwu/react-hooklink-ui/charts`, with `charts.css`; needs `@koiwu/react-hooklink-data`): `BarChart`
  (grouped or stacked), `LineChart`, `AreaChart`, `Histogram`, `ScatterChart`, `DonutChart`, `CandlestickChart`,
  `Sparkline` and `StatCard`. Drawn in SVG from numbers reduced in the worker (each slice of a line keeps its first,
  last, lowest and highest value; gaps stay gaps). Charts linked to the table and to each other through one
  `useDataViewState`; a chart applies every filter except its own. Every chart has "View as table", keyboard
  access to its points, a typed or two-click range, and a legend; colours are eight validated variables.

Known differences between browsers, left as the browser has them: in a right-to-left page, Chromium and Firefox turn the
Left and Right arrow keys round on a `Slider` and WebKit does not.
