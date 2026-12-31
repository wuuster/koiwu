// The public types. Nothing here runs: the worker client, the in-thread engine and the React hooks all speak
// this vocabulary, so a data source can be a worker, the engine itself, or something else entirely (a server).
import type { ErrorInfo } from './engine/errors';
import type { Limits } from './engine/limits';
import type { Collation, ColumnSpec, ColumnType, Direction } from './engine/values';

export type { Collation, ColumnSpec, ColumnType, Direction, ErrorInfo, Limits };

export type Format = 'csv' | 'tsv' | 'ndjson' | 'json';

export interface Column {
  /** Unique within the source: the header text, or `header#position` when the header is repeated. */
  key: string;
  /** The header as written (or `Column 1` when the file has no header row). */
  header: string;
  /** Position among the columns. */
  index: number;
  type: ColumnType;
  /** Decimal places, for `decimal` columns. */
  scale?: number;
  timeZone?: string;
  /** What the values look like. Offered, never applied: you choose the type. */
  suggestion?: { type: ColumnType; scale?: number; reason: string };
}

export interface SortSpec {
  column: string;
  direction?: Direction;
  /** `locale` (default), `natural` (numbers inside text in order) or `code` (code-unit order, fastest). */
  collation?: Collation;
}

export type FilterOp =
  | 'contains'
  | 'equals'
  | 'startsWith'
  | 'endsWith'
  | 'in'
  | 'eq'
  | 'ne'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'between'
  | 'isTrue'
  | 'isFalse'
  | 'isPresent'
  | 'isMissing'
  | 'isInvalid';

export interface Filter {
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

export interface Query {
  sort?: SortSpec[];
  /** All filters must match. */
  filters?: Filter[];
  /** Rows where any column contains this text, ignoring case. */
  search?: string;
  /** The only columns `search` looks in, so that an account number, say, is not matched. Left out, every column of the file. The `File` column of joined files is searched only when named here. Named text columns are kept in memory when it is free, read ahead of the first search, so that searching does not read the file again. */
  searchColumns?: string[];
}

export interface DataRow {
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

export interface Rows {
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

export type IssueKind =
  | 'ragged'
  | 'unclosed-quote'
  | 'invalid-record'
  | 'not-object'
  | 'duplicate-id'
  | 'missing-id'
  | 'blank'
  | 'truncated'
  | 'trailing-data'
  | 'loose-value'
  | 'duplicate-header'
  | 'empty-header'
  | 'unknown-field';

export interface Issue {
  kind: IssueKind;
  file: number;
  /** The record, starting at 1, when the problem is in one record. */
  record?: number;
  /** The line of the file that record starts on, counted from 1 as an editor does. Given for CSV rows that were left out. */
  line?: number;
  column?: string;
  message: string;
}

export interface Issues {
  /** The first problems, capped, so a hostile file cannot fill memory with messages. */
  items: Issue[];
  /** How many there were of each kind, always complete. */
  counts: Partial<Record<IssueKind, number>>;
  /** True when `items` stopped before the end. */
  capped: boolean;
}

export interface FileSummary {
  name: string;
  size: number;
  format: Format;
  /** Records found, records kept as rows, and records left out because they are malformed. */
  records: number;
  rows: number;
  rejected: number;
  blank: number;
}

export type Status = 'idle' | 'opening' | 'ready' | 'error';

export interface Snapshot {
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
  memory: { used: number; peak: number; limit: number };
  edits: { count: number; canUndo: boolean; canRedo: boolean };
  /** Columns whose values have warnings (dates in a clock change, for example). */
  warnings: Record<string, number>;
  /** How many times the worker was ended and replaced (it crashed, or did not stop when asked). */
  restarts?: number;
}

export interface Patch {
  /** `DataRow.row`. */
  row: number;
  column: string;
  value: string;
  /** What the editor showed. When given and the cell has changed since, the edit is refused as stale. */
  expected?: string;
}

export interface EditResult {
  revision: number;
  applied: number;
}

export interface ExportOptions {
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

export interface Stats {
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

export interface AggregateSpec {
  groupBy: string;
  measures?: Array<{ column: string; fn: 'count' | 'sum' | 'mean' | 'min' | 'max' }>;
  /** Most groups returned. Default 1,000. */
  limit?: number;
  /**
   * Which groups the limit keeps, and their order: `value`, the largest first measure first, with ties by the grouped
   * value; `key`, by the grouped value. Left out, the groups in the order the file first has them.
   */
  order?: 'value' | 'key';
}

export interface AggregateRow {
  key: string;
  count: number;
  values: Array<string | null>;
}

/** What to reduce to numbers a chart can draw. Every kind caps its output, so a chart never gets a million points. */
export type ChartSpec =
  | {
      kind: 'series';
      /** A numeric, decimal, integer or date column. */
      x: string;
      y: string;
      /** Pixel columns to keep: each keeps its first, last, lowest and highest value. Default 600, most 5,000. */
      buckets?: number;
    }
  | { kind: 'histogram'; column: string; /** Default 20, most 500. */ bins?: number }
  | { kind: 'scatter'; x: string; y: string; /** Default 2,000, most 10,000. */ limit?: number }
  | {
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
    };

/** The range of the x axis a point stands for, and what the range held. */
export interface ChartBucket {
  from: number;
  to: number;
  /** Rows in the range that have both an x and a y. */
  count: number;
  /** Rows in the range whose y is missing. */
  missing: number;
  min: number | null;
  max: number | null;
}

export type ChartResult =
  | {
      kind: 'series';
      revision: number;
      /** Points in order along x, never out of order. `y` is null where the data has a gap. `bucket` indexes `buckets`. */
      points: Array<{ x: number; y: number | null; bucket: number }>;
      buckets: ChartBucket[];
      /** Rows used, and rows with a missing or invalid x or y that were left out. */
      rows: number;
      skipped: number;
    }
  | {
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
    }
  | { kind: 'scatter'; revision: number; points: Array<[number, number]>; rows: number; /** True when only some rows are drawn. */ sampled: boolean; skipped: number }
  | {
      kind: 'ohlc';
      revision: number;
      /**
       * Each bucket that has records. `start` is its start as milliseconds on the calendar of `timeZone` (a wall clock read as UTC), for labels;
       * `from` and `to` are the real instants (milliseconds since 1970 UTC) at which it starts and the next one starts, which are what a filter on the
       * time column needs. A day on which the clocks change is 23 or 25 hours from `from` to `to`. Empty buckets are absent: a gap.
       */
      candles: Array<{ start: number; from: number; to: number; open: number; high: number; low: number; close: number; volume: number | null; count: number }>;
      timeZone: string;
      missing: number;
      /** Records whose high is below their low, left out. */
      invalid: number;
    };

export interface OpenOptions {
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

export interface DataSourceCapabilities {
  edit: boolean;
  export: boolean;
  aggregate: boolean;
  /** True when the rows can change under you (a server push). Files are not live. */
  live: boolean;
  /** `aggregate` honours `order`, so a chart keeps the groups as they come. Without it the chart sorts them itself. */
  ordered?: boolean;
}

export interface RequestOptions {
  signal?: AbortSignal;
}

export interface DataSource {
  readonly capabilities: DataSourceCapabilities;
  subscribe(listener: () => void): () => void;
  getSnapshot(): Snapshot;
  getRows(query: Query, range: { offset: number; limit: number; columns?: string[] }, options?: RequestOptions): Promise<Rows>;
  stats?(column: string, query: Query, options?: RequestOptions & { unique?: boolean }): Promise<Stats & { revision: number }>;
  aggregate?(spec: AggregateSpec, query: Query, options?: RequestOptions): Promise<{ revision: number; groups: AggregateRow[]; truncated: boolean }>;
  /** Reduces the rows a query matches to the numbers a chart draws: downsampled series, bins, a sample, candles. */
  chart?(spec: ChartSpec, query: Query, options?: RequestOptions): Promise<ChartResult>;
  edit?: {
    apply(patches: Patch[], options?: { revision?: number }): Promise<EditResult>;
    undo(): Promise<EditResult>;
    redo(): Promise<EditResult>;
  };
  export?(query: Query, options?: ExportOptions): ReadableStream<Uint8Array>;
  /** Sets the type of a column. Rows are re-read lazily. */
  setColumnType?(column: string, spec: ColumnSpec | ColumnType): Promise<void>;
  dispose(): void;
}
