# Changelog

## Unreleased

- Faster filtering and searching of a sorted table: the matching rows take the order already worked out instead of being sorted again.
- Fixed: after other files were opened on the same source, columns were no longer dropped to make room, so a large sort could fail with `memory`.
- Fixed: keeping the text a search looks in could push out a column in use when later rows were much longer than the first ones.
- Smaller install: no source maps and no changelog in the package, and `docs/spec.json` has one export per line.
- Faster on large files: sorting by one text column with up to 50,000 distinct values takes about a quarter of the time, and so does sorting by a number or date already read (a first sort by one gains about a fifth). Typing further into a search no longer reads the rows already ruled out. A search of every column is up to 40% quicker on wide files, NDJSON with records under 1,000 characters opens in about half the time and JSON arrays about a quarter faster, and export takes 12 to 35% less.
- Fixed: opening other files while a read, export or edit was under way could crash it or answer with nothing. It now rejects with `stale`.
- A binary file named `.csv` is refused as `not-csv`.
- Fixed: `order: 'key'` on text counts digits as numbers, so "Week 2" comes before "Week 10".
- `AggregateSpec.order` (`value` or `key`): which groups a `limit` keeps.
- A search that only grew looks among the last matches.
- `useDataViewState` with `searchColumns` puts them in `query` before anything is typed too.
- Docs: a new `docs/api.md` has every export on a line each, and `AGENTS.md` is shorter.
- Fixed: opening other files in the same `Engine` could answer a search with rows from the files before. Opening again now starts afresh.
- Fixed: `order: 'value'` could keep the wrong group when a total of `number` values passed the largest number.
- `DataSourceCapabilities.ordered`: how a source says that `aggregate` honours `order`.
- `Query.searchColumns` and the `useDataViewState` option of the same name: the only columns search looks in. Their text is kept in memory when it is free, and read ahead of the first search, so a search of a large file does not read it again.
- `useDataViewState` options `tieBreak` and `keepSorted`.
- Issues for CSV records that were left out (`ragged`, `unclosed-quote`) have the `line` of the file.

## 0.2.2

- `docs/spec.json`, for coding tools: every export with its import path, signature, summary and a complete example that is type-checked and loaded on a server, plus its traps, review notes, server rendering, React Native and sensitive-data marks. No code changes.

## 0.2.1

- The README and `AGENTS.md` say what bundlers can drop, and point to `@koiwu/react-hooklink-ai`; keywords for tree shaking.
- A value too long for any decimal (more than 38 digits, or too long to leave the column its places) no longer lowers the scale
  taken from the data, so the other values keep their places.
- A column declared with a scale of 21 or more that holds every sampled value is no longer offered floating point instead.

## 0.2.0

Docs for coding agents now ship inside the package. No engine or hook changes.

- `AGENTS.md`: a short guide for agents: the entry points, the rules that prevent wrong results (declare column types, always give a `decimal` its `scale`, show sums as text), and how to test without a Web Worker.
- `docs/`: `index.md` lists every page. Most are made from this README, so the two always agree; `worker-setup.md` is new, on Vite (nothing to configure: the dev server serves the worker and a build emits it), other bundlers, server rendering and tests.
- Each hook's doc comment links to its page.
- Install has a new part, "With a coding agent": the one line to add to your app's own `AGENTS.md` so an agent reads these docs first. In the 1.3 evals, that line is what cut Claude Code's cost per task (12 to 15%); the bundled docs alone were within noise.

## 0.1.1

A `decimal` column declared without a `scale` takes its scale from the data: the most decimal places in the first rows
(`sampleRows`, default 1,000), and never fewer than 2. Before, it was always 2, so a file of values with 4 places came back with
almost every value invalid and a sum that looked plausible but left them out. Values that were valid at the old default of 2
still are when their whole part has up to 18 digits; declare a `scale` for data with longer whole parts. The same applies to `setColumnType(column, 'decimal')`.

A column declared with a `scale` keeps it, since a declared scale is still a rule. When its first rows have more places than
that, and a larger scale would make those values valid, the column now carries a `suggestion` of a decimal with that scale and says why,
where before it offered nothing.

The inferred scale also leaves room for the whole part: a decimal holds 38 digits in all, so it stops at 20 places (leaving 18
whole digits for rows not yet read), and a long fraction in the first rows can no longer make a value such as `123456789.12`
invalid, in the first rows or after them. Declare a `scale` for data with more. A column whose values are beyond 30 places, or beyond the digit
limit, is suggested as a number. Column type changes made together finish in the order they were asked for, and a
column's `suggestion` is worked out again after each change, so a larger-scale suggestion is not lost to a "text" one or left
behind once it has been taken.

## 0.1.0

Fifth review round (HL-129, HL-130): a histogram of whole numbers or decimals gives its lowest and highest value as exact text (`extent`), and
the grouped sum and mean of plain numbers use the same compensated, overflow-safe sum as `stats`, so both give one answer.

Fourth review round (HL-122): the sum and mean of a plain-number column, and of one in `aggregate`, are right when a running total passes the
largest number on the way (1e308 + 1e308 − 1e308 is 1e308, not `NaN`), and are `null`, not `Infinity`, when the answer itself is past it.
A histogram of whole numbers or decimals says it is exact (`exact: true`), so a chart can name edges by their digits.

Third review round (HL-104, HL-106 to HL-108): a histogram of whole numbers or decimals past 2^53 is exact (HL-104); a histogram
and a line over the largest and smallest numbers have finite, increasing edges and lose no rows (HL-106); a day, week, month or
year that the clocks go back across the end of is two candles, so a candle's `from` and `to` hold exactly the rows it counts
(HL-107); a worker that restarts opens what was opened, not what the caller has changed since (HL-108); when the highest value is
the highest a decimal column can hold, the last histogram bin is closed (one past it is not a number a filter accepts). The worker budget is
25 KB gzipped (it was 24 KB) for the extra code.

Second review round (HL-97 to HL-102): histogram bins of whole numbers and decimals are whole numbers of units of the last
place, counted exactly, and every result carries `bounds`, the exact text of each edge, so a bin and the filter that
chooses it are the same rows (HL-99); candles in a time zone are kept by the instant they began, so an hour the clocks live
twice is two candles and none is empty or overlapping, and zones that change by 30 or 45 minutes are right (HL-100).

Fixed after an independent review (HL-79 to HL-96): sums of whole numbers and decimals are exact past 2^53 (`stats` and
`aggregate`); edits are applied one at a time, and two made at the same revision cannot both succeed; the edits replayed
after a worker restarts are copies of what was sent; a cancelled export never reaches the worker; a histogram of one
value is one bin, and its missing and invalid counts are within the query; chart work counts against the memory budget,
and more than 5,000 candles is refused; candles carry `from` and `to` instants for their time zone; rows and charts of a
source that was removed or replaced are not shown; `useSavedView` autosave does not overwrite a kept view on mount.

The first version. Opens CSV, TSV, NDJSON and JSON files of 100 MB or more in a Web Worker, for the table and charts in
Hooklink 1.2 and for use on its own.

- **Engine.** Streams a file once and keeps only where each record starts; decodes the rows you ask for; builds typed
  columns (`text`, `number`, `integer`, `decimal`, `boolean`, `date`) only when a sort, filter or sum needs one. Text
  sorts by `locale`, `natural` or `code` order. `integer` and `decimal` columns sort, filter and sum exactly, up to 38
  digits. Dates keep their meaning: a date alone is never shifted by a time zone.
- **Files.** CSV with quotes and embedded newlines, TSV, NDJSON and JSON arrays of objects, several files as separate
  sources or joined with `append`. The delimiter is found from the first rows. UTF-8, and UTF-16 with a byte order mark
  up to 64 MB. Records that cannot be read are left out and counted in `snapshot.issues`.
- **Edits.** An overlay with undo and redo; the file is never changed. A call is applied whole or not at all, and an
  `expected` value refuses an edit to a cell that has changed since it was shown.
- **Export.** Streamed CSV or JSON of the rows a query matches, with edits applied. The default mode is made for
  spreadsheets: every field is quoted and text that could run as a formula is defused.
- **Chart data.** `source.chart` with `series` (first, last, lowest and highest per slice; gaps kept), `histogram`,
  `scatter` (even sample with the extremes) and `ohlc` (calendar buckets in a named time zone). Hooks: `useChartData`,
  `useChartDataSet`, `useDataGroups`, `useDataSummaries` and `useSavedView` (opt-in, validated on read).
- **Limits.** One memory budget for everything the engine builds (default 256 MB). A request that would pass it is
  refused with `MemoryBudgetError` before anything is allocated, and the source keeps working. Limits on record size,
  columns, JSON depth and number length stop hostile files.
- **Worker.** Requests cancel at once; a worker that does not stop when asked is replaced, and edits are replayed into
  the new one. Opening and closing a file 50 times does not grow browser memory.
- **Hooks.** `useDataSource`, `useDataView`, `useDataSummary`, `useDataHistory` and `useDataViewState` for React 18 and
  19. A replaced request is cancelled and its answer dropped, so an old answer never replaces a newer one.
- **Entry points.** `@koiwu/react-hooklink-data` (starts the worker, 2.8 KB gzipped), `/react` (the hooks) and `/engine`
  (the engine in the calling thread, for tests and small data).

Measured on one laptop (Apple M4) in Chromium, Firefox and WebKit through Playwright, with a 100 MB CSV of 872,000 rows:
first rows in 24 ms, indexed in 0.3 s, a page change in 1 ms, a number sort in 0.8 s, a locale text sort in 2.2 s, a
cancel in 13 ms. The worker is 21 KB gzipped. Real desktop Safari, phones and slower laptops have not been measured.

Known limits, stated in the README: UTF-16 only with a byte order mark and up to 64 MB; a single-column CSV needs `""`
for an empty value; WebKit cannot read a very large `File` built in memory from `Blob` parts; `snapshot.memory` is
refreshed when a request moves it by 256 KB or more.
