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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function createDataSource(files: File[], options?: OpenOptions & SourceOptions): DataSource

function useDataSource(files: File[] | null | undefined, options?: DataSourceOptions): UseDataSource

interface OpenOptions {
    /** Override what the file name and first bytes say. */
    format?: Format;
    /** Default: found from the first rows. */
    delimiter?: string;
    /** Whether the first row of a CSV is the header. Default true. */
    header?: boolean;
    /** Types by column key or by header. */
    columns?: Record<string, ColumnSpec | ColumnType>;
    /** Several files: `separate` is the hook's job (one source each); `append` joins them as one table. */
    append?: boolean;
    /** A column whose text identifies a row. Default: file and record number. */
    idColumn?: string;
    /** Derived data above this many bytes is refused, not allocated. Default 256 MB. */
    memoryBudget?: number;
    limits?: Partial<Limits>;
    /** For `suggestion`s, and the scale of a `decimal` column declared without one: how many rows to look at. Default 1,000. */
    sampleRows?: number;
    /** Most edits kept for undo, in bytes. Default 32 MB. */
    historyBytes?: number;
}

interface SourceOptions {
    /** How long a cancelled request may take to stop before the worker is ended and made again. Default 2000 ms. */
    cancelGraceMs?: number;
    /** How many times a crashed or stuck worker is replaced before the source gives up. Default 2. */
    maxRestarts?: number;
}

interface DataSource {
    readonly capabilities: DataSourceCapabilities;
    subscribe(listener: () => void): () => void;
    getSnapshot(): Snapshot;
    getRows(query: Query, range: {
        offset: number;
        limit: number;
        columns?: string[];
    }, options?: RequestOptions): Promise<Rows>;
    stats?(column: string, query: Query, options?: RequestOptions & {
        unique?: boolean;
    }): Promise<Stats & {
        revision: number;
    }>;
    aggregate?(spec: AggregateSpec, query: Query, options?: RequestOptions): Promise<{
        revision: number;
        groups: AggregateRow[];
        truncated: boolean;
    }>;
    /** Reduces the rows a query matches to the numbers a chart draws: downsampled series, bins, a sample, candles. */
    chart?(spec: ChartSpec, query: Query, options?: RequestOptions): Promise<ChartResult>;
    edit?: {
        apply(patches: Patch[], options?: {
            revision?: number;
        }): Promise<EditResult>;
        undo(): Promise<EditResult>;
        redo(): Promise<EditResult>;
    };
    export?(query: Query, options?: ExportOptions): ReadableStream<Uint8Array>;
    /** Sets the type of a column. Rows are re-read lazily. */
    setColumnType?(column: string, spec: ColumnSpec | ColumnType): Promise<void>;
    dispose(): void;
}

type DataSourceOptions = OpenOptions & SourceOptions & {
    /**
     * Makes the source. The default runs the engine in a Web Worker. Pass `createInlineSource` from
     * "@koiwu/react-hooklink-data/engine" for tests, or your own source (a server, for example).
     * Changing this function does not reopen the files.
     */
    create?: (files: File[], options: OpenOptions & SourceOptions) => DataSource;
}

interface UseDataSource {
    /** The source to read from, or null before any files are given. */
    source: DataSource | null;
    snapshot: Snapshot;
    /** True while a new source is opening and the previous one is still shown. */
    switching: boolean;
}

type Format = 'csv' | 'tsv' | 'ndjson' | 'json'

interface ColumnSpec {
    type?: ColumnType;
    /**
     * Decimal places of a `decimal` column. Values with more places are invalid. When left out, the most places in the first rows
     * (`sampleRows`), never fewer than 2 and never more than 20, which leaves room for 18 whole digits in later rows.
     */
    scale?: number;
    /** For dates without an offset: flag times that do not exist (clocks going forward) or happen twice. */
    timeZone?: string;
    /** Text that means true or false in a `boolean` column, ignoring case. Default: true/yes/1 and false/no/0. */
    trueValues?: string[];
    falseValues?: string[];
}

type ColumnType = 'text' | 'number' | 'integer' | 'decimal' | 'boolean' | 'date'

interface Limits {
    /** The longest record, in bytes. */
    maxRecordBytes: number;
    maxColumns: number;
    /** How deeply JSON may nest. */
    maxJsonDepth: number;
    /** Digits in one number. Decimal arithmetic itself stops at 38. */
    maxNumberDigits: number;
    /** Problems kept in detail. All of them are counted. */
    maxStoredIssues: number;
    /** Reading stops when more than half of this many first records are rejected. */
    notCsvSample: number;
}

interface DataSourceCapabilities {
    edit: boolean;
    export: boolean;
    aggregate: boolean;
    /** True when the rows can change under you (a server push). Files are not live. */
    live: boolean;
}

interface Snapshot {
    status: Status;
    /** Counts up whenever what the rows show could change: opening, edits, undo and redo. */
    revision: number;
    columns: Column[];
    /** Rows in the source, before any filter. While opening it is a lower bound. */
    rowCount: number;
    /** 0 to 1 while opening. */
    progress: number;
    files: FileSummary[];
    issues: Issues;
    /** True when some records were left out, or the file was cut short. The table is not the whole file. */
    incomplete: boolean;
    error: ErrorInfo | null;
    /** Memory the engine has counted against its budget, its highest value, and the budget. */
    memory: {
        used: number;
        peak: number;
        limit: number;
    };
    edits: {
        count: number;
        canUndo: boolean;
        canRedo: boolean;
    };
    /** Columns whose values have warnings (dates in a clock change, for example). */
    warnings: Record<string, number>;
    /** How many times the worker was ended and replaced (it crashed, or did not stop when asked). */
    restarts?: number;
}

interface Query {
    sort?: SortSpec[];
    /** All filters must match. */
    filters?: Filter[];
    /** Rows where any column contains this text, ignoring case. */
    search?: string;
    /** The only columns `search` looks in, so that an account number, say, is not matched. Left out, every column of the file. The `File` column of joined files is searched only when named here. Named text columns are kept in memory when it is free, read ahead of the first search, so that searching does not read the file again. */
    searchColumns?: string[];
}

interface RequestOptions {
    signal?: AbortSignal;
}

interface Rows {
    /** The revision these rows were read at. Compare with the snapshot's: if they differ, the rows are stale. */
    revision: number;
    /** How many rows match the query. */
    total: number;
    offset: number;
    /** The keys of the columns, in the order of each row's `cells`. */
    columns: string[];
    rows: DataRow[];
    /** True while the file is still being read and these rows come from its beginning only. */
    partial?: boolean;
}

interface Stats {
    /** Rows counted: those with a usable value. */
    count: number;
    missing: number;
    invalid: number;
    /** The source text of the smallest and largest values. Null when there are none. */
    min: string | null;
    max: string | null;
    /** Exact for integers and decimals; floating point (compensated) for `number`. Null for text and booleans. */
    sum: string | null;
    mean: string | null;
    /** Distinct values. Only when asked for. */
    unique?: number;
    /** Booleans. */
    trueCount?: number;
}

interface AggregateSpec {
    groupBy: string;
    measures?: Array<{
        column: string;
        fn: 'count' | 'sum' | 'mean' | 'min' | 'max';
    }>;
    /** Most groups returned. Default 1,000. */
    limit?: number;
    /**
     * Which groups the limit keeps, and their order: `value`, the largest first measure first, with ties by the grouped
     * value; `key`, by the grouped value. Left out, the groups in the order the file first has them.
     */
    order?: 'value' | 'key';
}

interface AggregateRow {
    key: string;
    count: number;
    values: Array<string | null>;
}

type ChartSpec = {
    kind: 'series';
    /** A numeric, decimal, integer or date column. */
    x: string;
    y: string;
    /** Pixel columns to keep: each keeps its first, last, lowest and highest value. Default 600, most 5,000. */
    buckets?: number;
} | {
    kind: 'histogram';
    column: string; /** Default 20, most 500. */
    bins?: number;
} | {
    kind: 'scatter';
    x: string;
    y: string; /** Default 2,000, most 10,000. */
    limit?: number;
} | {
    kind: 'ohlc';
    time: string;
    open: string;
    high: string;
    low: string;
    close: string;
    volume?: string;
    bucket: 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';
    /** The calendar the buckets follow, an IANA name. Default UTC. */
    timeZone?: string;
}

type ChartResult = {
    kind: 'series';
    revision: number;
    /** Points in order along x, never out of order. `y` is null where the data has a gap. `bucket` indexes `buckets`. */
    points: Array<{
        x: number;
        y: number | null;
        bucket: number;
    }>;
    buckets: ChartBucket[];
    /** Rows used, and rows with a missing or invalid x or y that were left out. */
    rows: number;
    skipped: number;
} | {
    kind: 'histogram';
    revision: number;
    /** The bin edges, for drawing: bin `i` runs from `edges[i]` to `edges[i + 1]`. */
    edges: number[];
    counts: number[];
    missing: number;
    invalid: number;
    min: number | null;
    max: number | null;
    /**
     * The same edges as the text a filter on the column reads, exact (a decimal column's edges are decimals with its scale; a whole-number
     * column's are whole numbers). A bin holds its lower edge and not its upper one, except the last bin (unless `lastClosed` is false), which holds
     * both, so choosing bin `i` is `gte bounds[i]` and `lt bounds[i + 1]` (the last: `between`) and selects exactly the `counts[i]` rows counted. Absent for dates,
     * whose edges are whole milliseconds. For a column of whole numbers or decimals (`exact` is true) they are written in full even past 9,007,199,254,740,991,
     * where the numbers in `edges` are rounded; for a column of other numbers they are the text of each edge as a number.
     */
    bounds?: string[];
    /** True when `bounds` are exact digits (whole-number and decimal columns) and `edges` may be rounded copies of them. */
    exact?: boolean;
    /** The lowest and the highest value as exact text, when `exact` (the numbers in `min` and `max` may be rounded copies). */
    extent?: [string, string];
    /** False when the last bin does not hold its upper edge either (a whole-number or decimal column with a bin for each possible value). Otherwise the last bin holds both. */
    lastClosed?: boolean;
} | {
    kind: 'scatter';
    revision: number;
    points: Array<[number, number]>;
    rows: number; /** True when only some rows are drawn. */
    sampled: boolean;
    skipped: number;
} | {
    kind: 'ohlc';
    revision: number;
    /**
     * Each bucket that has records. `start` is its start as milliseconds on the calendar of `timeZone` (a wall clock read as UTC), for labels;
     * `from` and `to` are the real instants (milliseconds since 1970 UTC) at which it starts and the next one starts, which are what a filter on the
     * time column needs. A day on which the clocks change is 23 or 25 hours from `from` to `to`. Empty buckets are absent: a gap.
     */
    candles: Array<{
        start: number;
        from: number;
        to: number;
        open: number;
        high: number;
        low: number;
        close: number;
        volume: number | null;
        count: number;
    }>;
    timeZone: string;
    missing: number;
    /** Records whose high is below their low, left out. */
    invalid: number;
}

interface Patch {
    /** `DataRow.row`. */
    row: number;
    column: string;
    value: string;
    /** What the editor showed. When given and the cell has changed since, the edit is refused as stale. */
    expected?: string;
}

interface EditResult {
    revision: number;
    applied: number;
}

interface ExportOptions {
    format?: 'csv' | 'json';
    /** `safe` (default) is made for spreadsheets: formulas are defused. `raw` writes the values as they are. */
    mode?: 'safe' | 'raw';
    /** Which columns, in what order. Default: all. */
    columns?: string[];
    delimiter?: string;
    /** A byte order mark at the start of a CSV, so spreadsheets read it as UTF-8. Default: on for `safe`. */
    bom?: boolean;
    signal?: AbortSignal;
}
```
