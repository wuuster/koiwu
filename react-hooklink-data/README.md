# @koiwu/react-hooklink-data

> **Coding agents:** read [AGENTS.md](AGENTS.md) in this package first (`node_modules/@koiwu/react-hooklink-data/AGENTS.md`). The full docs are beside it in `docs/`, and match the installed version.

Open CSV, TSV, NDJSON and JSON files of 100 MB or more in the browser, then sort, filter, summarise, edit and export
them without freezing the page. The work happens in a Web Worker; React hooks give you one page of rows at a time.
Made to sit under the table and charts in the Hooklink 1.2 components, and useful without them.

Live examples and API reference: https://hooklink.github.io/

- **Big files stay on disk.** The worker reads the file in pieces and keeps only where each record starts. It decodes
  the rows you ask for, and builds a typed column (to sort, filter or sum) only when something needs it.
- **Nothing is rounded.** Every cell is the text that was in the file. A `decimal` column sorts, filters and sums
  exactly, up to 38 digits, so `9007199254740993.0001` stays `9007199254740993.0001`.
- **Your file is never changed.** Edits are an overlay with undo and redo. Export writes a new file, streamed.
- **Refuses instead of crashing.** Everything the engine builds is counted against a memory budget, and a request that
  would go over it is refused with an error before anything is allocated.
- **No dependencies.** React is an optional peer (18 or 19); the engine does not use it. ES modules only.

## Install

```bash
npm install @koiwu/react-hooklink-data
```

Import only what you use. Hooklink is ES modules with `"sideEffects": false`, so bundlers drop the rest.

For AI features (questions about data, streamed text for screen readers, tool approval) see `@koiwu/react-hooklink-ai`; `npx -p @koiwu/react-hooklink-ai hooklink-mcp` serves these docs over MCP.

The page starts the worker with `new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })`, so it needs a
bundler that understands that form. It is tested with Vite, built and previewed, in Chromium, Firefox and WebKit.
It also works in a production build of Next.js 16.5 with Turbopack and with webpack, tried by hand in Chromium. [docs/worker-setup.md](docs/worker-setup.md) has the setup for Vite, Next.js, tests and server rendering.

### With a coding agent

If a coding agent works in your app, add this line to your app's own `AGENTS.md` (or `CLAUDE.md`), so it reads Hooklink's docs before it uses the packages:

```markdown
This app uses Hooklink. Before you use `@koiwu/react-hooklink`, `@koiwu/react-hooklink-ui`, `@koiwu/react-hooklink-data` or `@koiwu/react-hooklink-ai`, read the `AGENTS.md` in that package (`node_modules/@koiwu/<package>/AGENTS.md`).
```

In the 1.3 evals, Claude Code with this line opened the docs more often and spent 12 to 15% less per task than without the docs. With the bundled docs alone, the saving was within noise. The numbers are in [the 1.3 eval results](https://github.com/wuuster/koiwu/blob/master/evals/history/1.3.md).

## Quick start

```tsx
import { useState } from 'react';
import { useDataSource, useDataView, useDataViewState } from '@koiwu/react-hooklink-data/react';

export function FileTable() {
  const [files, setFiles] = useState<File[]>([]);
  const data = useDataSource(files);
  const state = useDataViewState({ pageSize: 50 });
  const view = useDataView(data, state.query, { offset: state.offset, limit: state.pageSize });
  const { status, progress, error } = data.snapshot;

  return (
    <div>
      <input
        type="file"
        multiple
        accept=".csv,.tsv,.json,.ndjson,.jsonl"
        aria-label="Choose files"
        onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
      />
      {status === 'opening' && <p role="status">Reading {Math.round(progress * 100)}%</p>}
      {status === 'error' && <p role="alert">{error?.message}</p>}
      <table>
        <thead>
          <tr>
            {view.columns.map((key) => (
              <th key={key}>
                <button type="button" onClick={() => state.toggleSort(key)}>
                  {key}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {view.rows.map((row) => (
            <tr key={row.id}>
              {row.cells.map((cell, index) => (
                <td key={index}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" disabled={state.page === 0} onClick={() => state.setPage(state.page - 1)}>
        Previous
      </button>
      <button type="button" disabled={state.page + 1 >= state.pageCount(view.total)} onClick={() => state.setPage(state.page + 1)}>
        Next
      </button>
      <p>{view.total.toLocaleString()} rows</p>
    </div>
  );
}
```

While the file is still being read, `view.partial` is true and the rows come from the start of the file, so the first
page appears at once. When indexing finishes the rows are asked for again.

Pass the same `File` objects on each render (keep them in state, as above). A new array holding the same files does not
reopen anything, but a freshly made `File` does.

## How it works

1. **Index.** The worker streams the file once in 8 MB reads, finds where each record starts (respecting quotes, and
   braces and strings in JSON), and keeps only those positions. A 100 MB CSV of 872,000 rows needs about 7 MB.
2. **Read.** `getRows` reads the bytes of the records you ask for and decodes them. Paging a file costs the same
   however large it is.
3. **Columns on demand.** Sorting, filtering and summing build a typed column from the text, once, and cache it.
   Sorts and filters produce a list of row numbers, never copies of the rows.
4. **One budget.** Positions, columns, row lists and edits all count against `memoryBudget` (256 MB by default).
   Under pressure the engine drops least recently used columns and row lists first; if the request still does not
   fit it fails with `MemoryBudgetError`, code `memory`, and the source keeps working.
5. **Always cancellable.** Changing a query cancels the earlier request. A worker that does not stop when asked is
   replaced, and your edits are replayed into the new one.

## Entry points

| Import | What it holds |
|---|---|
| `@koiwu/react-hooklink-data` | `createDataSource` (starts the worker), the types and the error classes. About 2.8 KB gzipped. The engine is not in it. |
| `@koiwu/react-hooklink-data/react` | The hooks. |
| `@koiwu/react-hooklink-data/engine` | The same engine, in the calling thread: for tests, Node scripts and small data. Opening a big file here blocks the page in slices of about 12 ms. |

`createDataSource(files, options)` returns a `DataSource` at once and fills it in as the file is read: `subscribe`,
`getSnapshot`, `getRows`, `stats`, `aggregate`, `edit`, `export`, `setColumnType`, `dispose`. Call `dispose()` when you
are done: it ends the worker and frees its memory. The hooks do this for you.

## Opening files

The format comes from the file name (`.csv`, `.tsv`, `.txt`, `.ndjson`, `.jsonl`, `.json`) and, without a known
name, from the first bytes. A name that says what a file is wins over sniffing. Pass `format` to override.

| Format | What is read |
|---|---|
| CSV, TSV | RFC 4180 with quoted fields, doubled quotes and newlines inside quotes. The delimiter (`,` tab `;` `|`) is found from the first rows unless you pass `delimiter`. The first row is the header unless `header: false`. |
| NDJSON | One JSON object per line. The keys of the objects become the columns. |
| JSON | An array of objects. The columns are every key found in any record, and a record without a key has an empty cell. Numbers are kept as written, so large ones are not rounded. A file that is a single object is refused with a message that suggests `.ndjson`; array items that are not objects are left out and counted. |

Nested values in JSON are shown as JSON text in the cell. Records that cannot be read (a ragged CSV row, an unclosed
quote, JSON that is not an object) are left out and counted: `snapshot.incomplete` is true and `snapshot.issues`
says which and where. A table built from such a file is not the whole file, and the snapshot says so.

To list the rows that were left out, read `snapshot.issues.items`. A CSV record that was left out has its `record`
number and the `line` of the file it starts on:

```tsx
import { useDataSource } from '@koiwu/react-hooklink-data/react';

export function Rejected({ files }: { files: File[] }) {
  const { snapshot } = useDataSource(files);
  return (
    <ul>
      {snapshot.issues.items
        .filter((issue) => issue.line !== undefined)
        .map((issue) => (
          <li key={`${issue.file}:${issue.record}`}>
            Line {issue.line}: {issue.message}
          </li>
        ))}
    </ul>
  );
}
```

`counts` is always complete; `items` stops at a limit, and `capped` says when it did.

Several files: pass them all and add `append: true` to join them as one table. Columns with the same header line up,
a column a file lacks is empty for its rows, and a `File` column says which file each row came from. Or open each file
with its own `useDataSource` for separate tables.

| Option | Meaning |
|---|---|
| `format`, `delimiter`, `header` | Override what is detected. |
| `columns` | Types by column key or header. See below. |
| `idColumn` | A column whose text identifies a row. Default: file and record number. Duplicates and missing ids are reported. |
| `append` | Join several files as one table. |
| `memoryBudget` | Bytes the engine may use for what it builds. Default 256 MB. |
| `limits` | Hostile-input limits: `maxRecordBytes` (16 MiB), `maxColumns` (16,384), `maxJsonDepth` (64), `maxNumberDigits` (1,000). |
| `sampleRows` | Rows looked at when suggesting column types. Default 1,000. |
| `historyBytes` | Memory kept for undo. Default 32 MB. |

## Column types

Every column starts as `text`. The engine looks at the first rows and offers a `suggestion` on each `Column` (with the
reason), but never applies one: you decide, so a column of zip codes is not quietly turned into numbers.

```tsx
import { useDataSource } from '@koiwu/react-hooklink-data/react';

export function Orders({ files }: { files: File[] }) {
  const data = useDataSource(files, {
    idColumn: 'order_id',
    columns: {
      amount: { type: 'decimal', scale: 2 },
      quantity: 'integer',
      placed: 'date',
      shipped: 'boolean',
    },
  });
  return <p>{data.snapshot.columns.map((column) => `${column.key}: ${column.type}`).join(', ')}</p>;
}
```

| Type | Sorts and filters as | Notes |
|---|---|---|
| `text` | Text, by `locale` (default), `natural` or `code` order | `locale` uses `Intl.Collator`; `code` is fastest. |
| `number` | A floating-point number | Sums are compensated, not exact. |
| `integer` | An exact integer | Sums are exact. |
| `decimal` | An exact decimal with `scale` places (0 to 30) | Up to 38 digits. A value with more places than `scale` is invalid, not rounded. Without a `scale`, the column takes the most places in its first rows, never fewer than 2 and never more than 20 (so 18 whole digits still fit; a longer whole part may not). Declare `scale` for longer whole parts, or when later rows may have more places, or more than 20. |
| `boolean` | true or false | `trueValues` and `falseValues` change what counts. Default true/yes/1 and false/no/0. |
| `date` | A point in time | A date alone is a calendar day and is never shifted. With an offset it is an instant. Without one it is ordered by its written clock reading. `timeZone` flags times that do not exist or happen twice. |

A value that does not fit its column's type is `invalid`: it is kept as written, and can be found with the `isInvalid`
filter. Empty values are `missing`. In a sort, valid values come first, then invalid ones, then missing ones, in
ascending and descending order alike.

## Sorting, filtering and search

`useDataViewState` holds the query and the page, and `useDataView` asks the source for it. Changing the query goes back
to the first page, and a request that is replaced is cancelled, so an old answer never replaces a newer one.

```tsx
import { useDataSource, useDataView, useDataViewState } from '@koiwu/react-hooklink-data/react';

export function Search({ files }: { files: File[] }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  const state = useDataViewState({ pageSize: 25, sort: [{ column: 'amount', direction: 'desc' }] });
  const view = useDataView(data, state.query, { offset: state.offset, limit: state.pageSize });

  return (
    <div>
      <input
        type="search"
        aria-label="Search every column"
        value={state.search}
        onChange={(event) => state.setSearch(event.target.value)}
      />
      <button type="button" onClick={() => state.setColumnFilter('amount', { op: 'between', value: '100', value2: '500' })}>
        Between 100 and 500
      </button>
      <button type="button" onClick={() => state.setColumnFilter('amount', null)}>
        Clear the filter
      </button>
      <p>
        {view.total.toLocaleString()} rows{view.stale ? ' (updating)' : ''}
      </p>
    </div>
  );
}
```

| Filter `op` | Keeps rows where the column |
|---|---|
| `contains`, `startsWith`, `endsWith`, `equals` | has that text (ignoring case unless `caseSensitive`) |
| `in` | equals one of `values` |
| `eq`, `ne`, `gt`, `gte`, `lt`, `lte`, `between` | compares with `value` (and `value2`), read the way the column reads its own values |
| `isTrue`, `isFalse` | is that boolean |
| `isPresent`, `isMissing`, `isInvalid` | has a usable value, no value, or a value that does not fit the type |

Add `not: true` to any filter to keep the rows that do not match. All filters must match. `search` keeps rows where
any column contains the text, ignoring case; `searchColumns` names the only columns it looks in, so that an account
number, say, is not matched. The `File` column of joined files is searched only when it is named there.
Named text columns can preload after a page request. Default and mixed searches cache lowercase cell text on first use when memory allows. Edits discard that cache.
`useDataViewState` takes `searchColumns` too, and `tieBreak` (the order of rows that tie in the chosen sort, and of all
rows before one is chosen) and `keepSorted` (`toggleSort` goes ascending, descending, ascending, never back to off).

Sorting is stable: rows that compare equal stay in file order, and a descending sort reverses only the comparison.
Sort several columns by passing several `SortSpec`s, or with `toggleSort(column, { additive: true })`.

## Chart data

`source.chart(spec, query)` reduces the rows a query matches to the few numbers a chart needs, in the worker, so a chart of a
100 MB file moves kilobytes between threads. There are four kinds:

| `spec.kind` | Returns |
|---|---|
| `series` (`x`, `y`, `buckets` up to 5,000, default 600) | points along x. The x range is cut into slices; each keeps its first (lowest x), last (highest x), lowest-y and highest-y record, in x order, so a spike survives. A slice whose rows all lack a y is a point with `y: null` (a gap); an empty slice is skipped. Each point names its slice: `{from, to, count, missing, min, max}`. |
| `histogram` (`column`, `bins` up to 500, default 20) | `edges`, `counts`, and how many rows were `missing` or `invalid` among the rows the query matches. A bin holds its lower edge and not its upper one; the last bin holds both. `bounds` writes each edge as the text a filter reads, exactly, so choosing bin `i` (`gte bounds[i]` and `lt bounds[i + 1]`, the last `between`) selects the `counts[i]` rows that were counted. Whole-number and decimal columns are binned in whole units of their last place: a bin is a whole number of units wide, there can be fewer bins than asked for, and when there are no more possible values than bins each value gets a bin (`lastClosed` is then `false`: every bin, the last too, is half-open), unless the highest value is the highest a column can hold, whose successor is not a number a filter accepts: the last bin is then closed). Plain numbers are counted against the same edges, and so are whole numbers and decimals past 2^53 (kept exactly, as BigInts). Edges are always finite and strictly increasing, also for the largest and smallest numbers (`-1e308` to `1e308`, `1e16` to `1e16 + 4`): when the numbers are closer together than the bins would be, there are fewer bins. A column of one value is one bin. |
| `scatter` (`x`, `y`, `limit` up to 10,000, default 2,000) | at most `limit` points: an even sample that always includes the extremes of both axes, with `sampled` and the number of `rows`. |
| `ohlc` (`time`, `open`, `high`, `low`, `close`, `volume?`, `bucket`, `timeZone`) | one candle per calendar period in the time zone you name (weeks start Monday): open of the earliest row, close of the latest, the extremes, and the summed volume. Each candle has `start` (the period as a wall-clock label) and `from` and `to`, the real instants it starts and ends (a day on which the clocks change is 23 or 25 hours), which are what a filter on the time column needs. In a time zone whose clocks change, an hour that is lived twice is two candles, each an hour long, and the hour that is skipped is not a candle; a candle cut by a change of less than an hour (Lord Howe, St John's, Adelaide) starts or stops at the change. A day, week, month or year the clocks go back across the end of (01:00 back to 23:00, say) is two candles, one for each stretch of time the clock reads it, so the `from` and `to` of a candle hold exactly the rows it counts. A period with no rows is not a candle; a row with high below low is counted as `invalid` and left out. More than 5,000 candles is refused: choose a larger bucket. |

Text columns are refused. Decimals are returned as numbers (divided by their scale), so a chart is exact to what a screen can
show, and the exact text is still in `stats` and the table.

In React: `useChartData(data, spec, query)`, `useChartDataSet(data, specs, query)` (several series, one query),
`useDataGroups(data, {groupBy, measures}, query)` (counts, sums, means, minimums and maximums by value),
`useDataSummaries(data, columns?, query)` (`useDataSummary` for many columns at once, at most 100), and
`useSavedView(state, {key, filterColumns, search, extra, autoSave})`, which keeps the sort, page size, search and the
filters on the columns you list, plus any settings of your own, in `localStorage` (or storage you pass). It touches
storage only when you call `save()`, `restore()` or `clear()`, or turn on `autoSave`, and it reads back only what it can
validate. `useDataHistory` and `useDataViewState` are as before.

## Selection

`state.selection` remembers selected rows by `DataRow.id`, so it survives sorting, filtering and paging. `selectAll()`
selects every row the current query matches, however many, and is stored as "all except these": it takes constant
memory. Changing the filters or the search clears the selection, because it would mean different rows. Changing the sort keeps it.

## Summaries

```tsx
import { useDataSource, useDataSummary } from '@koiwu/react-hooklink-data/react';

export function Total({ files }: { files: File[] }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  const summary = useDataSummary(data, 'amount');
  const stats = summary.stats;
  return stats ? (
    <dl>
      <dt>Rows with an amount</dt>
      <dd>{stats.count.toLocaleString()}</dd>
      <dt>Total</dt>
      <dd>{stats.sum}</dd>
      <dt>Missing or invalid</dt>
      <dd>{stats.missing + stats.invalid}</dd>
    </dl>
  ) : (
    <p>Working…</p>
  );
}
```

`stats` gives count, missing, invalid, min, max, sum and mean as text, a distinct count when asked (`{ unique: true }`)
and a true count for booleans. The sum is exact for integers and decimals; the mean is rounded. For plain numbers a sum or mean is right even when a running total passes the largest number on the way (1e308 + 1e308 − 1e308), and is empty (`null`) when the answer itself is past it. Pass the query to summarise only the rows it
matches. `source.aggregate({ groupBy, measures })` groups and sums, with at most 1,000 groups unless you raise `limit`.

## Editing

```tsx
import { DataError } from '@koiwu/react-hooklink-data';
import { useDataHistory, useDataSource, useDataView } from '@koiwu/react-hooklink-data/react';

export function Rename({ files }: { files: File[] }) {
  const data = useDataSource(files);
  const history = useDataHistory(data);
  const view = useDataView(data, {}, { offset: 0, limit: 20 });
  const first = view.rows[0];

  async function rename(value: string) {
    if (!first) return;
    try {
      // `expected` is what the editor showed. If the cell has changed since, the edit is refused.
      await history.apply([{ row: first.row, column: view.columns[0]!, value, expected: first.cells[0] }]);
    } catch (error) {
      if (error instanceof DataError && error.code === 'stale') return;
      throw error;
    }
  }

  return (
    <div>
      <button type="button" onClick={() => void rename('Edited')}>
        Edit the first cell
      </button>
      <button type="button" disabled={!history.canUndo} onClick={() => void history.undo()}>
        Undo
      </button>
      <button type="button" disabled={!history.canRedo} onClick={() => void history.redo()}>
        Redo
      </button>
      <p>{history.count} edits</p>
    </div>
  );
}
```

- Edits are text, and are applied all at once or not at all. A bad edit (a row that does not exist, a column that is
  not stored in the file, an `expected` that no longer matches) throws a `DataError` with code `invalid-edit` or
  `stale` and changes nothing.
- One call is one undo step, so 10,000 edits made together undo together.
- Edited rows list the changed positions in `DataRow.edited`. Sorts, filters, summaries and exports all see the edits.
- `useDataView` reloads when an edit lands. Pass `revision` in the options to `apply` to refuse edits made against a
  view that has since changed.
- Edits are lost when the source is disposed. Export, or keep your own copy, before you close it.

## Export

```tsx
import type { DataSource, Query } from '@koiwu/react-hooklink-data';

export async function downloadCsv(source: DataSource, query: Query) {
  const stream = source.export?.(query, { format: 'csv' });
  if (!stream) return;
  const blob = await new Response(stream).blob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'export.csv';
  link.click();
  URL.revokeObjectURL(link.href);
}
```

The export is a `ReadableStream`: it writes the rows the query matches, in the query's order, with edits applied, and
never holds the whole result. The example collects it into a `Blob`, which does hold it; to write straight to disk
where the browser allows it, pass the stream to a file you opened with `showSaveFilePicker`.

`mode: 'safe'` (the default) is made for spreadsheets: it quotes every field and puts `'` in front of any text that
begins with `=`, `+`, `-`, `@`, a tab or a line break (or their full-width forms), so a value cannot run as a formula.
A plain number such as `-5` is left alone. `mode: 'raw'` writes values exactly as they are. CSV uses CRLF line endings and, in safe mode, a byte order mark so spreadsheets read it as
UTF-8. `format: 'json'` writes an array of objects.

## Starting state and reset

`useDataViewState` takes the starting `pageSize`, `sort`, `filters` and `search`, and `reset()` returns to them with no
selection. It does not write to storage. Saving a view is up to you, and a filter value can be personal, so decide
which ones are kept.

## Errors, limits and memory

`snapshot.status` is `idle`, `opening`, `ready` or `error`. A failed open, and a request that fails, carry a
`DataError` with a `code`:

| Code | Meaning |
|---|---|
| `memory` | The request would pass `memoryBudget`. Nothing was allocated; the source still works. |
| `not-csv` | A `.csv` that looks like binary data. |
| `format` | The file is not the shape its name says (a single JSON object, for example). |
| `encoding` | UTF-16 without a byte order mark, or larger than 64 MB. |
| `limit-record`, `limit-columns`, `limit-depth`, `limit-number` | A hostile-input limit was passed. |
| `invalid-query`, `invalid-edit`, `stale` | The request itself was wrong, or out of date. |
| `worker-error`, `worker-terminated`, `disposed`, `io`, `unsupported` | The worker, the browser or the source could not do it. |

`aborted` is not a failure: it is what a cancelled request ends with, and the hooks ignore it.

`snapshot.memory` is `{ used, peak, limit }` in bytes for what the engine builds. It is refreshed when a request
builds something that moves it by 256 KB or more, not on every request. It does not include the browser's own
memory for the page and the worker, so the page uses more than `used`.

## Without React, and in tests

```tsx
import { createInlineSource } from '@koiwu/react-hooklink-data/engine';

export async function firstCity() {
  const source = createInlineSource([new File(['id,city\n1,Osaka\n2,Lima\n'], 'cities.csv')]);
  await new Promise<void>((resolve) => {
    const stop = source.subscribe(() => {
      if (source.getSnapshot().status === 'ready') {
        stop();
        resolve();
      }
    });
  });
  const { rows } = await source.getRows({ sort: [{ column: 'city' }] }, { offset: 0, limit: 1 });
  source.dispose();
  return rows[0]?.cells[1];
}
```

The hooks accept your own source: pass `create` to `useDataSource` (`createInlineSource` for a test, or a function that
returns anything implementing `DataSource`, such as a client for a server).

## Measured speed

On one laptop (Apple M4, 16 GB), headless Chromium, Firefox and WebKit through Playwright, for a 100 MB CSV of 872,000
rows with twelve columns. The slowest of the three is shown. The tests that produce these numbers are in the
repository (`npm run test:perf`), and each has a limit it must stay under.

| What | Time |
|---|---:|
| First rows on screen | 24 ms |
| Whole file indexed | 0.3 s |
| Change page | 1 ms |
| Sort 872,000 rows by a number | 0.8 s |
| Sort by a text column with near-unique accented names, locale order | 2.2 s |
| Filter by text, or by a range | 0.5 s, 13 ms |
| Exact sum of a decimal column | 1.0 s |
| Cancel a running request | 13 ms |
| 10,000 edits in one call | 88 ms |
| Index a 100 MB NDJSON file, checking every record | 1.3 s |
| Index a 100 MB JSON array, checking every record | 1.5 s |
| Three 100 MB files open together and sorted | 4.3 s |

Opening, reading and closing a file 50 times, browser memory stayed flat from the tenth cycle to the fiftieth in all
three, and every worker ended.

**Not measured yet:** real desktop Safari (WebKit here is Playwright's build), phones, and slower laptops. Do not read
these numbers as a promise for those.

## Limits and known behavior

- **Memory.** A budget is a promise about what the engine builds, not about the page. Raise `memoryBudget` knowingly.
- **UTF-16** is read only with a byte order mark, and only up to 64 MB. Larger files are refused with a message to
  save them as UTF-8.
- **WebKit** cannot read a very large `File` that was built in memory from `Blob` parts. Files chosen by the user or
  dropped from disk work.
- **CSV with one column**: an empty value must be written as `""`, because a blank line is skipped.
- **NDJSON and JSON** are checked record by record when they are opened, to find every key and every bad record. For
  100 MB that took 1.3 to 1.5 s, against 0.3 s for CSV. Nested objects and arrays are shown as JSON text.
- **Warnings.** `snapshot.warnings` (dates that fall in a clock change, for example) is filled in when a column is first
  built. A column has no entry until something has used it, and an edit does not update it until the column is built again.
- **Not live.** Files do not change under the engine; a source whose rows can change under you says so with
  `capabilities.live`.
- **Text is the data model.** Every cell is a string. Typed values are for ordering, filtering and summing, and are
  never written back: exports contain the text as read or as edited.

## License

MIT. Made by [Koiwu Beyan](https://koiwu.com), Senior Front-End / Full-Stack Engineer. Report a bug or ask a question in
[GitHub issues](https://github.com/wuuster/koiwu/issues).
