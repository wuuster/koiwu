<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Sorting, filtering, search, selection and summaries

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
Named text columns are also faster: their text is kept in memory when it is free, read ahead of the first search.
`useDataViewState` takes `searchColumns` too, and `tieBreak` (the order of rows that tie in the chosen sort, and of all
rows before one is chosen) and `keepSorted` (`toggleSort` goes ascending, descending, ascending, never back to off).

Sorting is stable: rows that compare equal stay in file order, and a descending sort reverses only the comparison.
Sort several columns by passing several `SortSpec`s, or with `toggleSort(column, { additive: true })`.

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

## Starting state and reset

`useDataViewState` takes the starting `pageSize`, `sort`, `filters` and `search`, and `reset()` returns to them with no
selection. It does not write to storage. Saving a view is up to you, and a filter value can be personal, so decide
which ones are kept.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
const MAX_SUMMARY_COLUMNS = 100

function useChartData(data: UseDataSource, spec: ChartSpec | null, query?: Query): UseChartData

function useChartDataSet(data: UseDataSource, specs: ChartSpec[], query?: Query): UseChartDataSet

function useDataGroups(data: UseDataSource, spec: AggregateSpec | null, query?: Query): UseDataGroups

function useDataSummaries(data: UseDataSource, columns?: string[], query?: Query, options?: {
    unique?: boolean;
}): UseDataSummaries

function useDataSummary(data: UseDataSource, column: string | null, query?: Query, options?: {
    unique?: boolean;
}): UseDataSummary

function useDataView(data: UseDataSource, query: Query, page: Page): UseDataView

function useDataViewState(options?: DataViewStateOptions): UseDataViewState

interface UseDataSource {
    /** The source to read from, or null before any files are given. */
    source: DataSource | null;
    snapshot: Snapshot;
    /** True while a new source is opening and the previous one is still shown. */
    switching: boolean;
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

interface Query {
    sort?: SortSpec[];
    /** All filters must match. */
    filters?: Filter[];
    /** Rows where any column contains this text, ignoring case. */
    search?: string;
    /** The only columns `search` looks in, so that an account number, say, is not matched. Left out, every column of the file. The `File` column of joined files is searched only when named here. Named text columns are kept in memory when it is free, read ahead of the first search, so that searching does not read the file again. */
    searchColumns?: string[];
}

interface UseChartData {
    /** The reduced numbers for the spec, or null before the first answer or when the source cannot chart. */
    chart: ChartResult | null;
    loading: boolean;
    /** `chart` answers an earlier spec or query and a newer answer is loading. */
    stale: boolean;
    error: Error | null;
}

interface UseChartDataSet {
    /** One answer per spec, in order; null before the first. */
    charts: ChartResult[] | null;
    loading: boolean;
    stale: boolean;
    error: Error | null;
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

interface UseDataGroups {
    groups: AggregateRow[] | null;
    /** There are more groups than `limit`; only the first are returned. */
    truncated: boolean;
    loading: boolean;
    stale: boolean;
    error: Error | null;
}

interface UseDataSummaries {
    /** Statistics by column key. */
    stats: Record<string, Stats> | null;
    loading: boolean;
    stale: boolean;
    error: Error | null;
}

interface UseDataSummary {
    stats: (Stats & {
        revision: number;
    }) | null;
    loading: boolean;
    stale: boolean;
    error: Error | null;
}

interface Page {
    offset: number;
    limit: number;
    /** Column keys to return; default all. */
    columns?: string[];
}

interface UseDataView {
    /** The latest answer, or null before the first. */
    result: Rows | null;
    rows: DataRow[];
    /** How many rows match the query (before paging). */
    total: number;
    /** Column keys of `rows[i].cells`, in order. */
    columns: string[];
    /** True while the file is still opening and only its first rows are shown. */
    partial: boolean;
    loading: boolean;
    /** `rows` belong to an earlier query or page and a newer answer is loading. */
    stale: boolean;
    error: Error | null;
}

interface DataViewStateOptions {
    pageSize?: number;
    sort?: SortSpec[];
    filters?: Filter[];
    search?: string;
    /** The only columns the search looks in. Left out, every column. */
    searchColumns?: string[];
    /** Orders rows that tie in the chosen sort, such as `[{ column: 'id', direction: 'asc' }]`. It is in `query`, not in `sort`. */
    tieBreak?: SortSpec[];
    /** A sorted column stays sorted: a header goes ascending, descending, ascending, never back to off. */
    keepSorted?: boolean;
}

interface UseDataViewState {
    /** What to ask the source for. The same object until sort, filters or search change. */
    query: Query;
    /** Zero-based page. */
    page: number;
    pageSize: number;
    offset: number;
    pageCount(total: number): number;
    setPage(page: number): void;
    setPageSize(pageSize: number): void;
    sort: SortSpec[];
    setSort(sort: SortSpec[]): void;
    /** Cycles ascending, descending, off for one column (no off with `keepSorted`). With `additive`, other columns keep their place in the sort. */
    toggleSort(column: string, options?: {
        additive?: boolean;
    }): void;
    filters: Filter[];
    setFilters(filters: Filter[]): void;
    /** Replaces every filter on one column with this one, or removes them with null. */
    setColumnFilter(column: string, filter: Omit<Filter, 'column'> | null): void;
    search: string;
    setSearch(search: string): void;
    /** Back to the options this was started with: first page, no selection. */
    reset(): void;
    selection: Selection;
    toggleSelected(id: string): void;
    /** Selects or deselects these rows (the rows of the page on screen, for a header checkbox). */
    setSelected(ids: string[], selected: boolean): void;
    /** Selects everything the current query matches, not only the page on screen. */
    selectAll(): void;
    clearSelection(): void;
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

interface SortSpec {
    column: string;
    direction?: Direction;
    /** `locale` (default), `natural` (numbers inside text in order) or `code` (code-unit order, fastest). */
    collation?: Collation;
}

interface Filter {
    column: string;
    op: FilterOp;
    /** The operand, as text: it is read the way the column reads its own values. */
    value?: string;
    /** The upper end of `between`. */
    value2?: string;
    /** For `in`. */
    values?: string[];
    /** Text operators ignore case unless this is true. */
    caseSensitive?: boolean;
    /** Keep the rows that do NOT match. */
    not?: boolean;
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

interface AggregateRow {
    key: string;
    count: number;
    values: Array<string | null>;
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

interface DataRow {
    /** Position among all rows of the source, before any filter or sort. Stable; use it to address edits. */
    row: number;
    /** Identity that survives sorting, filtering and paging: `file:record`, or the id column's text. */
    id: string;
    /** The record's position in its file, starting at 1 (the header is not counted). */
    record: number;
    /** Which file it came from, when several were added together. */
    file: number;
    /** The text of each requested column, as in the file or as edited. Nothing is rounded or reformatted. */
    cells: string[];
    /** Positions in `cells` that have been edited. */
    edited?: number[];
}

interface Selection {
    /** False: `ids` are the selected rows. True: every row the query matches is selected except `ids`. */
    all: boolean;
    ids: ReadonlySet<string>;
    isSelected(id: string): boolean;
    /** How many rows are selected, given how many the query matches. */
    count(total: number): number;
}
```
