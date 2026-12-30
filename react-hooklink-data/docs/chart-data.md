<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Chart data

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

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useSavedView(state: UseDataViewState, options: SavedViewOptions): UseSavedView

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

interface SavedViewOptions {
    /** Where it is kept under. */
    key: string;
    /** Default: `localStorage` when there is one. */
    storage?: ViewStorage | null;
    /**
     * The columns whose filter values may be kept. Default none: a filter value is often what a person typed, so it is
     * kept only for columns you name. The sort and page size are always kept; the search text is kept with `search: true`.
     */
    filterColumns?: string[];
    search?: boolean;
    /** Your own settings to keep and give back. */
    extra?: unknown;
    /** Called with `extra` when a view is restored. */
    onRestoreExtra?: (extra: unknown) => void;
    /** Keep the view whenever it changes, after it has been still for this many milliseconds. Default: only when `save()` is called. */
    autoSave?: number | false;
}

interface UseSavedView {
    /** There is a kept view under this key. */
    saved: boolean;
    /** Keeps the view as it is now. */
    save(): void;
    /** Puts the kept view back. False when there is none, or what was kept cannot be used. */
    restore(): boolean;
    /** Forgets the kept view. */
    clear(): void;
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

interface Selection {
    /** False: `ids` are the selected rows. True: every row the query matches is selected except `ids`. */
    all: boolean;
    ids: ReadonlySet<string>;
    isSelected(id: string): boolean;
    /** How many rows are selected, given how many the query matches. */
    count(total: number): number;
}

interface ViewStorage {
    getItem(key: string): string | null;
    setItem(key: string, value: string): void;
    removeItem(key: string): void;
}
```
