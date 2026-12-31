<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# The data engine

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

Every prop and return value: [api.md](api.md).
