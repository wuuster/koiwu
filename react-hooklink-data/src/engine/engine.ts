// The data engine: open files, answer questions about them (pages, sorts, filters, summaries), keep edits on top,
// and write results out. It runs in a worker in the browser and in the same thread in tests and in Node; it has
// the same interface either way. Every derived array is counted against one memory budget.
import { MemoryBudget } from './budget';
import { Slicer } from './bytes';
import { ColumnCache } from './columns';
import { EditLog, type Change } from './edits';
import { AbortError, DataError, MemoryBudgetError, toErrorInfo } from './errors';
import { MAX_BINS, MAX_BUCKETS, MAX_SCATTER, candles, downsample, gridHistogram, histogram, sample } from './chart';
import { isValidTimeZone } from './dates';
import { csvLine, jsonValue } from './export';
import { formatScaled, meanScaled } from './decimal';
import { resolveLimits, type Limits } from './limits';
import { buildSegment, IssueCollector, prepareFile, summarize, unifyColumns, type ColumnDraft } from './open';
import { compileFilter, selectRows, type Test } from './query';
import { Flights, WindDown } from './share';
import type { Segment, Source } from './segment';
import { slicedSort } from './sort';
import {
  comparator,
  createBuilder,
  fittingScale,
  isPresent,
  patchColumn,
  resolveSpec,
  suggestType,
  valueState,
  type ColumnData,
  type ResolvedSpec,
} from './values';
import type {
  ChartResult,
  ChartSpec,
  AggregateRow,
  AggregateSpec,
  Column,
  ColumnSpec,
  ColumnType,
  DataRow,
  DataSource,
  DataSourceCapabilities,
  EditResult,
  ExportOptions,
  Filter,
  OpenOptions,
  Patch,
  Query,
  RequestOptions,
  Rows,
  Snapshot,
  SortSpec,
  Stats,
} from '../types';

interface ColState {
  column: Column;
  spec: ResolvedSpec;
  sources: Source[];
  virtual?: 'file';
  version: number;
  /** Bytes a text value in this column takes, from a sample, for reserving room before building it. */
  textBytes: number;
}

interface ViewEntry {
  rows: Uint32Array;
  used: number;
}

const VIEW_LIMIT = 6;
const PAGE_LIMIT = 10_000;
const MAX_GROUPS = 100_000;
/** A change in memory use smaller than this is not worth a new snapshot. */
const MEMORY_NOTICE_BYTES = 256 * 1024;

export type EngineFile = Blob & { name?: string };

/** Sums of plain numbers are also kept shrunk by 2^-64 (exact), so a sum whose middle went past the largest number still ends right. */
const SHRINK = 2 ** -64;
/** Adds to a running sum kept as two numbers: the sum and what rounding lost. */
function addTo(acc: number[], value: number): void {
  const t = acc[0]! + value;
  acc[1]! += Math.abs(acc[0]!) >= Math.abs(value) ? acc[0]! - t + value : value - t + acc[0]!;
  acc[0] = t;
}
/** A sum or mean of plain numbers, or null when the answer is itself past the largest number. */
function floatResult(plain: number, shrunk: number, n: number, mean: boolean): string | null {
  const v = Number.isFinite(plain) ? (mean ? plain / n : plain) : (mean ? shrunk / n : shrunk) / SHRINK;
  return Number.isFinite(v) ? String(v) : null;
}

export class Engine implements DataSource {
  readonly capabilities: DataSourceCapabilities = { edit: true, export: true, aggregate: true, live: false };

  private readonly options: OpenOptions;
  private readonly limits: Limits;
  private readonly budget: MemoryBudget;
  private readonly cache: ColumnCache;
  private readonly edits: EditLog;
  private readonly issues: IssueCollector;
  private readonly lifetime = new AbortController();
  private readonly windDown = new WindDown();
  private readonly columnFlights = new Flights<number, ColumnData>(this.windDown);
  private readonly viewFlights = new Flights<string, Uint32Array | null>(this.windDown);
  private readonly textFlights = new Flights<string, void>(this.windDown);
  /** The last search answered: typing on only narrows it. */
  private lastSearch: { scope: string; needle: string; view: string } | null = null;
  private readonly views = new Map<string, ViewEntry>();
  private readonly listeners = new Set<() => void>();
  private readonly offPressure: () => void;

  private segments: Segment[] = [];
  private rowStarts: number[] = [0];
  private cols: ColState[] = [];
  private byKey = new Map<string, number>();
  private revision = 0;
  private editEpoch = 0;
  private tick = 0;
  private disposed = false;
  private preview: { columns: Column[]; rows: string[][]; segment: Segment } | null = null;
  private snapshot: Snapshot;
  private lastProgress = 0;
  private idColumn = -1;
  private appendedFileColumn = false;
  private warnings: Record<string, number> = {};

  constructor(options: OpenOptions = {}) {
    this.options = options;
    this.limits = resolveLimits(options.limits);
    this.budget = new MemoryBudget(options.memoryBudget);
    this.cache = new ColumnCache(this.budget);
    this.edits = new EditLog(this.budget, options.historyBytes);
    this.issues = new IssueCollector(this.limits.maxStoredIssues);
    this.offPressure = this.budget.onPressure((needed) => this.reclaimViews(needed));
    this.snapshot = this.makeSnapshot('idle', 0, null);
  }

  // ---- state and subscription -------------------------------------------------------------------------------

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot(): Snapshot {
    return this.snapshot;
  }

  private makeSnapshot(status: Snapshot['status'], progress: number, error: Snapshot['error']): Snapshot {
    return {
      status,
      revision: this.revision,
      columns: this.cols.length ? this.cols.map((c) => c.column) : (this.preview?.columns ?? []),
      rowCount: status === 'ready' ? this.totalRows : (this.preview?.rows.length ?? 0),
      progress,
      files: this.segments.map(summarize),
      issues: this.issues.snapshot(),
      incomplete: this.segments.some((s) => s.rejected > 0) || (this.issues.counts.truncated ?? 0) > 0 || (this.issues.counts['trailing-data'] ?? 0) > 0,
      error,
      memory: { used: this.budget.accounted, peak: this.budget.peak, limit: this.budget.limit },
      edits: { count: this.edits.count, canUndo: this.edits.canUndo, canRedo: this.edits.canRedo },
      warnings: this.warnings,
    };
  }

  private publish(status = this.snapshot.status, progress = this.snapshot.progress, error: Snapshot['error'] = this.snapshot.error) {
    this.snapshot = this.makeSnapshot(status, progress, error);
    for (const listener of [...this.listeners]) listener();
  }

  /**
   * The memory figure in a snapshot is read when the snapshot is made, so after something that allocates (a column, a
   * sorted view) a new snapshot is made if the figure has moved by enough to matter.
   */
  private noteMemory() {
    if (this.disposed || this.snapshot.status === 'opening') return;
    if (Math.abs(this.budget.accounted - this.snapshot.memory.used) >= MEMORY_NOTICE_BYTES) this.publish();
  }

  private get totalRows() {
    return this.rowStarts[this.rowStarts.length - 1]!;
  }

  private setProgress(fraction: number) {
    const now = performance.now();
    if (fraction < 1 && now - this.lastProgress < 80) return;
    this.lastProgress = now;
    this.publish('opening', Math.min(1, fraction));
  }

  private check() {
    if (this.disposed) throw new DataError('disposed', 'this data source has been disposed');
  }

  /** For everything that needs the whole file indexed. While opening, only pages from the beginning are served. */
  private ready() {
    this.check();
    if (this.snapshot.status !== 'ready') throw new DataError('invalid-query', this.snapshot.status === 'opening' ? 'the source is still opening' : 'the source could not be opened');
  }

  // ---- opening ----------------------------------------------------------------------------------------------

  /** Reads the files and resolves when the source is ready. Rejects (and shows the error) when it cannot. */
  async open(files: EngineFile[]): Promise<void> {
    this.check();
    if (files.length === 0) throw new DataError('format', 'no files to open');
    this.publish('opening', 0, null);
    try {
      await this.load(files);
      this.publish('ready', 1, null);
    } catch (error) {
      if (this.disposed) throw error;
      this.dropAll();
      this.publish('error', 0, toErrorInfo(error));
      throw error;
    }
  }

  private async load(files: EngineFile[]) {
    const signal = this.lifetime.signal;
    const ctx = { limits: this.limits, budget: this.budget, issues: this.issues, signal, header: this.options.header !== false, delimiter: this.options.delimiter, format: this.options.format };
    const prepared = [];
    for (const file of files) prepared.push(await prepareFile(file, ctx));
    const totalBytes = prepared.reduce((sum, p) => sum + p.blob.size, 0) || 1;

    await this.makePreview(prepared[0]!, ctx);

    const segments: Segment[] = [];
    let done = 0;
    for (let i = 0; i < prepared.length; i++) {
      const p = prepared[i]!;
      const weight = p.blob.size / totalBytes;
      const base = done;
      try {
        segments.push(await buildSegment(p, i, ctx, (f) => this.setProgress(0.95 * (base + f * weight))));
      } catch (error) {
        for (const s of segments) this.releaseSegment(s);
        throw error;
      }
      done += weight;
    }
    this.segments = segments;
    this.rowStarts = [0];
    for (const s of segments) this.rowStarts.push(this.rowStarts[this.rowStarts.length - 1]! + s.rows);
    this.appendedFileColumn = this.options.append === true && segments.length > 1;
    const drafts = unifyColumns(segments, this.appendedFileColumn);
    this.cols = drafts.map((d, i) => this.makeColumn(d, i));
    this.byKey = new Map(this.cols.map((c, i) => [c.column.key, i]));
    await this.sampleColumns(signal);
    if (this.options.idColumn !== undefined) await this.checkIds(signal);
    this.preview = null;
    this.revision++;
  }

  private releaseSegment(segment: Segment) {
    this.budget.release(segment.memoryBytes);
  }

  private makeColumn(draft: ColumnDraft, index: number): ColState {
    const given = this.options.columns?.[draft.key] ?? this.options.columns?.[draft.header];
    const spec = resolveSpec(given);
    const column: Column = { key: draft.key, header: draft.header, index, type: spec.type };
    if (spec.type === 'decimal') column.scale = spec.scale;
    if (spec.timeZone) column.timeZone = spec.timeZone;
    return { column, spec, sources: draft.sources, ...(draft.virtual ? { virtual: draft.virtual } : {}), version: 0, textBytes: 40 };
  }

  /** The first rows of the first file, so something can be shown before the whole file is indexed. */
  private async makePreview(first: { blob: Blob; name: string; format: Snapshot['files'][number]['format']; delimiter: string }, ctx: Parameters<typeof buildSegment>[2]) {
    const HEAD = 1024 * 1024;
    try {
      const head = first.blob.size > HEAD ? first.blob.slice(0, HEAD) : first.blob;
      const scratch = new IssueCollector(0);
      const budget = new MemoryBudget(32 * 1024 * 1024);
      const segment = await buildSegment({ ...first, blob: head }, 0, { ...ctx, issues: scratch, budget });
      if (head !== first.blob && segment.kind !== 'json' && segment.rows > 0) segment.rows -= 1; // the last record may be cut off
      const keys = uniqueKeysOf(segment.keys);
      const columns = keys.map((key, index): Column => ({ key, header: segment.keys[index]!, index, type: 'text' }));
      const count = Math.min(200, segment.rows);
      const sources = segment.keys.map((name, i): Source => (segment.kind === 'csv' ? i : name));
      const rows = count > 0 ? await segment.readRows(Array.from({ length: count }, (_, i) => i), segment.picker(sources), sources.length) : [];
      this.preview = { columns, rows, segment };
      this.revision++; // what the rows show has just changed, so anything that asked earlier should ask again
      this.publish('opening', 0);
    } catch {
      this.preview = null; // a preview is a courtesy; the real open reports any real problem
    }
  }

  /** Looks at the first rows of every column: how big its text is, what type it looks like, and some counts. */
  private async sampleColumns(signal: AbortSignal) {
    const want = this.options.sampleRows ?? 1000;
    const n = Math.min(want, this.totalRows);
    if (n === 0) return;
    const rows = Array.from({ length: n }, (_, i) => i);
    const cells = await this.readCells(rows, this.cols.map((_, i) => i), signal);
    this.cols.forEach((col, c) => {
      const samples = cells.map((row) => row[c]!);
      let bytes = 0;
      for (const s of samples) bytes += s.length;
      col.textBytes = Math.max(16, Math.ceil((bytes / samples.length) * 2) + 24);
      this.fitColumn(col, samples);
    });
  }

  /** Sets a decimal column's scale and the column's suggestion from its first rows, replacing whatever was there. */
  private fitColumn(col: ColState, samples: readonly string[]) {
    delete col.column.suggestion; // the column object is already this column's own, as the open or the type change made it
    if (samples.length === 0) return;
    const scaleSuggestion = col.spec.type === 'decimal' ? this.fitScale(col, samples) : undefined;
    const suggestion = suggestType(samples, col.spec.type === 'decimal' ? col.spec.scale : 0);
    // A larger scale for a declared decimal column is more useful than "this looks like text", so it keeps its place.
    if (scaleSuggestion) col.column.suggestion = scaleSuggestion;
    else if (suggestion.type !== col.spec.type) {
      col.column.suggestion = { type: suggestion.type, ...(suggestion.scale === undefined ? {} : { scale: suggestion.scale }), reason: suggestion.reason };
    }
  }

  /**
   * A decimal column given no scale takes the most places in its first rows, and never fewer than 2, so values that would have
   * been valid at the old default of 2 still are. A column given a scale keeps it, and is offered a larger one when its first rows need it.
   */
  private fitScale(col: ColState, samples: readonly string[]): Column['suggestion'] | undefined {
    const { scale, complete } = fittingScale(samples, col.spec.scale);
    if (col.spec.scaleFromData) {
      col.spec = { ...col.spec, scale };
      col.column = { ...col.column, scale };
      return undefined;
    }
    // Offered only when taking it makes every value in these rows valid.
    return complete && scale > col.spec.scale
      ? { type: 'decimal', scale, reason: `values have up to ${scale} places, more than the ${col.spec.scale} declared` }
      : undefined;
  }

  private async checkIds(signal: AbortSignal) {
    const key = this.options.idColumn!;
    const at = this.byKey.get(key) ?? this.cols.findIndex((c) => c.column.header === key);
    if (at < 0) throw new DataError('invalid-query', `there is no column "${key}" to use as the row id`, { column: key });
    this.idColumn = at;
    const rows = this.totalRows;
    this.budget.reserve(rows * 80, 'the duplicate check on the id column');
    try {
      const seen = new Set<string>();
      const slicer = new Slicer(signal, undefined);
      await this.scanColumns([at], slicer, (row, cells) => {
        const id = cells[0]!;
        if (id === '') this.issues.add({ kind: 'missing-id', file: this.fileOf(row), message: 'this row has no id', record: this.recordOfRow(row) });
        else if (seen.has(id)) this.issues.add({ kind: 'duplicate-id', file: this.fileOf(row), message: `the id "${id}" appears more than once`, record: this.recordOfRow(row), column: key });
        else seen.add(id);
      });
    } finally {
      this.budget.release(rows * 80);
    }
  }

  // ---- reading cells ----------------------------------------------------------------------------------------

  private locate(row: number): { segment: Segment; s: number; local: number } {
    let lo = 0;
    let hi = this.segments.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >>> 1;
      if (this.rowStarts[mid]! <= row) lo = mid;
      else hi = mid - 1;
    }
    return { segment: this.segments[lo]!, s: lo, local: row - this.rowStarts[lo]! };
  }
  private fileOf(row: number) {
    return this.locate(row).s;
  }
  private recordOfRow(row: number) {
    const { segment, local } = this.locate(row);
    return segment.recordOf(local);
  }

  private pickerFor(segment: Segment, s: number, columns: number[]) {
    const sources = columns.map((c) => (this.cols[c]!.virtual ? null : this.cols[c]!.sources[s]!));
    return segment.picker(sources);
  }

  /** The text of these columns for these rows (global row numbers, in the order given), with edits applied. */
  private async readCells(rows: ArrayLike<number>, columns: number[], signal?: AbortSignal): Promise<string[][]> {
    const result = new Array<string[]>(rows.length);
    const bySegment = new Map<number, Array<{ at: number; local: number }>>();
    for (let at = 0; at < rows.length; at++) {
      const { s, local } = this.locate(rows[at]!);
      let list = bySegment.get(s);
      if (!list) bySegment.set(s, (list = []));
      list.push({ at, local });
    }
    await Promise.all(
      [...bySegment].map(async ([s, list]) => {
        const segment = this.segments[s]!;
        const cells = await segment.readRows(list.map((x) => x.local), this.pickerFor(segment, s, columns), columns.length, signal);
        list.forEach((x, k) => {
          const out = cells[k]!;
          columns.forEach((c, j) => {
            if (this.cols[c]!.virtual === 'file') out[j] = segment.name;
          });
          result[x.at] = out;
        });
      }),
    );
    if (!this.edits.empty) {
      for (let at = 0; at < rows.length; at++) {
        const edited = this.edits.rowCells(rows[at]!);
        if (!edited) continue;
        columns.forEach((c, j) => {
          const text = edited.get(c);
          if (text !== undefined) result[at]![j] = text;
        });
      }
    }
    return result;
  }

  private async cellText(row: number, column: number): Promise<string> {
    return (await this.readCells([row], [column]))[0]![0]!;
  }

  /** Visits every row in order with the text of these columns (edits applied). Sliced and cancellable. */
  private async scanColumns(columns: number[], slicer: Slicer, visit: (row: number, cells: string[]) => void) {
    for (let s = 0; s < this.segments.length; s++) {
      const segment = this.segments[s]!;
      const base = this.rowStarts[s]!;
      const picker = this.pickerFor(segment, s, columns);
      const fileColumns = columns.map((c, j) => (this.cols[c]!.virtual === 'file' ? j : -1)).filter((j) => j >= 0);
      const overlay = !this.edits.empty;
      await segment.scan(0, segment.rows, picker, columns.length, slicer, (local, cells) => {
        const row = base + local;
        for (const j of fileColumns) cells[j] = segment.name;
        if (overlay) {
          const edited = this.edits.rowCells(row);
          if (edited) columns.forEach((c, j) => void (edited.has(c) && (cells[j] = edited.get(c)!)));
        }
        visit(row, cells);
      });
    }
  }

  // ---- built columns ----------------------------------------------------------------------------------------

  private colIndex(key: string): number {
    const at = this.byKey.get(key);
    if (at === undefined) throw new DataError('invalid-query', `there is no column "${key}"`, { column: key });
    return at;
  }

  private columnData(column: number, signal?: AbortSignal): Promise<ColumnData> {
    const cached = this.cache.get(column);
    if (cached) return Promise.resolve(cached);
    return this.columnFlights.join(column, signal, async (own) => {
      const col = this.cols[column]!;
      for (;;) {
        const version = col.version;
        const builder = createBuilder(col.spec, this.totalRows, this.budget, col.textBytes, this.limits.maxNumberDigits);
        try {
          await this.scanColumns([column], new Slicer(own), (row, cells) => builder.add(row, cells[0]!));
        } catch (error) {
          builder.discard();
          throw error;
        }
        const data = builder.finish();
        if (col.version !== version) {
          // the column was edited (or retyped) while it was being built: build it again from the new text
          this.budget.release(data.bytes);
          continue;
        }
        this.cache.set(column, data, column === this.idColumn);
        this.noteWarnings(col, data);
        return data;
      }
    });
  }

  private noteWarnings(col: ColState, data: ColumnData) {
    if (data.warnings > 0 && this.warnings[col.column.key] !== data.warnings) {
      this.warnings = { ...this.warnings, [col.column.key]: data.warnings };
      this.publish();
    }
  }

  /**
   * Keeps the text of the columns a search looks in, so that the next one does not read the file again. All those
   * not yet built are read in one pass, and only into memory that is free: search never pushes out a column that a
   * sort or filter is using. Only when every one of them is text: what is built of another type is not its text,
   * so the search reads the file for it anyway and keeping the rest would gain nothing.
   */
  private keepText(columns: number[], signal: AbortSignal): Promise<void> {
    if (columns.some((c) => this.cols[c]!.spec.type !== 'text')) return Promise.resolve();
    const missing = columns.filter((c) => !this.cache.get(c));
    if (missing.length === 0) return Promise.resolve();
    return this.textFlights.join(missing.join(), signal, async (own) => {
      const needed = missing.reduce((sum, c) => sum + this.totalRows * (8 + this.cols[c]!.textBytes), 0);
      if (!this.budget.fits(needed)) return;
      const cols = missing.map((c) => this.cols[c]!);
      const versions = cols.map((col) => col.version);
      const builders = cols.map((col) => createBuilder(col.spec, this.totalRows, this.budget, col.textBytes, this.limits.maxNumberDigits));
      try {
        await this.scanColumns(missing, new Slicer(own), (row, cells) => {
          for (let j = 0; j < builders.length; j++) builders[j]!.add(row, cells[j]!);
        });
      } catch (error) {
        for (const builder of builders) builder.discard();
        throw error;
      }
      missing.forEach((c, j) => {
        let data: ColumnData;
        try {
          data = builders[j]!.finish();
        } catch (error) {
          builders[j]!.discard(); // longer text than was sampled, and no room for it: the search reads the file
          if (error instanceof MemoryBudgetError) return;
          throw error;
        }
        // edited while it was being read: leave it, and the next search reads it again
        if (cols[j]!.version !== versions[j]) this.budget.release(data.bytes);
        else this.cache.set(c, data, c === this.idColumn);
      });
      this.noteMemory();
    });
  }

  // ---- views: filtering, searching, sorting -----------------------------------------------------------------

  private reclaimViews(needed: number): number {
    let freed = 0;
    for (const [key, entry] of [...this.views].sort((a, b) => a[1].used - b[1].used)) {
      if (freed >= needed) break;
      freed += entry.rows.byteLength;
      this.dropView(key);
    }
    return freed;
  }
  private dropView(key: string) {
    const entry = this.views.get(key);
    if (!entry) return;
    this.budget.release(entry.rows.byteLength);
    this.views.delete(key);
  }
  private storeView(key: string, rows: Uint32Array) {
    this.dropView(key);
    this.views.set(key, { rows, used: ++this.tick });
    while (this.views.size > VIEW_LIMIT) {
      const oldest = [...this.views].sort((a, b) => a[1].used - b[1].used)[0]!;
      this.dropView(oldest[0]);
    }
  }

  private normalize(query: Query) {
    const filters = (query.filters ?? []).map((f) => ({ ...f, column: this.cols[this.colIndex(f.column)]!.column.key }));
    const sort = (query.sort ?? []).map((s) => ({ ...s, column: this.cols[this.colIndex(s.column)]!.column.key }));
    const search = (query.search ?? '').trim();
    const searchColumns = search && query.searchColumns ? [...new Set(query.searchColumns.map((column) => this.colIndex(column)))].sort((a, b) => a - b) : undefined;
    return { filters, sort, search, searchColumns };
  }

  private versionKey(columns: Iterable<string>) {
    return [...new Set(columns)].map((k) => `${this.byKey.get(k)}@${this.cols[this.byKey.get(k)!]!.version}`).join(',');
  }

  /** The row numbers a query selects, in order. Null means every row in file order. */
  private rowsFor(query: Query, signal?: AbortSignal): Promise<Uint32Array | null> {
    const { filters, sort, search, searchColumns } = this.normalize(query);
    const filterKey = filters.length || search ? `f:${JSON.stringify([filters, search, searchColumns])}|${this.versionKey(filters.map((f) => f.column))}|${search ? this.editEpoch : ''}` : '';
    const sortKey = sort.length ? `s:${JSON.stringify(sort)}|${this.versionKey(sort.map((s) => s.column))}` : '';
    if (!filterKey && !sortKey) return Promise.resolve(null);
    const fullKey = `${filterKey}||${sortKey}`;
    const hit = this.views.get(fullKey);
    if (hit) {
      hit.used = ++this.tick;
      return Promise.resolve(hit.rows);
    }
    return this.viewFlights.join(fullKey, signal, async (own) => {
      let rows: Uint32Array | null = null;
      if (filterKey) {
        const cached = this.views.get(`${filterKey}||`);
        if (cached) {
          cached.used = ++this.tick;
          rows = cached.rows;
        } else {
          const scope = search ? `${JSON.stringify([filters, searchColumns])}|${this.versionKey(filters.map((f) => f.column))}|${this.editEpoch}` : '';
          const needle = search.toLowerCase();
          // the matches of a longer text are among those of the text it grew from
          const last = this.lastSearch;
          const narrowed = last && last.scope === scope && needle.includes(last.needle) ? this.views.get(last.view) : undefined;
          rows = narrowed ? await this.searchRows(narrowed.rows, search, searchColumns, new Slicer(own), own) : await this.filterRows(filters, search, searchColumns, own);
          this.storeView(`${filterKey}||`, rows);
          if (search) this.lastSearch = { scope, needle, view: `${filterKey}||` };
        }
      }
      if (sortKey) {
        rows = await this.sortRows(rows, sort, own);
        this.storeView(fullKey, rows);
      }
      return rows;
    });
  }

  private async filterRows(filters: Filter[], search: string, searchColumns: number[] | undefined, signal: AbortSignal): Promise<Uint32Array> {
    const slicer = new Slicer(signal);
    let rows: Uint32Array | null = null;
    const n = this.totalRows;
    if (filters.length) {
      const tests: Test[] = [];
      for (const f of filters) {
        const c = this.colIndex(f.column);
        tests.push(compileFilter(f, await this.columnData(c, signal), this.cols[c]!.spec));
      }
      rows = await selectRows(n, null, tests, slicer, this.budget);
    }
    if (search) {
      const found = await this.searchRows(rows, search, searchColumns, slicer, signal);
      if (rows) this.budget.release(rows.byteLength);
      rows = found;
    }
    return rows!;
  }

  private async searchRows(candidates: Uint32Array | null, search: string, columns: number[] | undefined, slicer: Slicer, signal: AbortSignal): Promise<Uint32Array> {
    const needle = search.toLowerCase();
    // the file name column is searched only when it is asked for by name
    const all = columns ?? this.cols.map((_, i) => i).filter((i) => !this.cols[i]!.virtual);
    if (columns) await this.keepText(columns, signal);
    const kept: string[][] = [];
    for (const c of all) {
      const data = this.cache.get(c);
      if (data?.kind === 'text') kept.push(data.keys);
    }
    const found: number[] = [];
    const matches = (text: string) => text !== '' && text.toLowerCase().includes(needle);
    if (kept.length === all.length) {
      const count = candidates ? candidates.length : this.totalRows;
      for (let i = 0; i < count; i++) {
        const row = candidates ? candidates[i]! : i;
        for (const texts of kept) {
          if (!matches(texts[row]!)) continue;
          found.push(row);
          break;
        }
        if ((i & 1023) === 1023) await slicer.tick();
      }
    } else {
      const wanted = candidates ? new Set<number>(candidates) : null;
      await this.scanColumns(all, slicer, (row, cells) => {
        if ((!wanted || wanted.has(row)) && cells.some(matches)) found.push(row);
      });
    }
    this.budget.reserve(found.length * 4, 'the matching rows');
    return Uint32Array.from(found);
  }

  private async sortRows(base: Uint32Array | null, sort: SortSpec[], signal: AbortSignal): Promise<Uint32Array> {
    const compares: Array<(a: number, b: number) => number> = [];
    for (const s of sort) {
      const c = this.colIndex(s.column);
      compares.push(comparator(await this.columnData(c, signal), s.direction ?? 'asc', s.collation ?? 'locale'));
    }
    const compare = compares.length === 1 ? compares[0]! : (a: number, b: number) => {
      for (const cmp of compares) {
        const d = cmp(a, b);
        if (d !== 0) return d;
      }
      return 0;
    };
    return slicedSort(base ? base.length : this.totalRows, compare, { signal, budget: this.budget }, base ?? undefined);
  }

  // ---- pages ------------------------------------------------------------------------------------------------

  async getRows(query: Query, range: { offset: number; limit: number; columns?: string[] }, options: RequestOptions = {}): Promise<Rows> {
    this.check();
    const { offset, limit } = range;
    if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(limit) || limit < 0 || limit > PAGE_LIMIT) {
      throw new DataError('invalid-query', `a page needs a whole offset from 0 and a limit from 0 to ${PAGE_LIMIT}`);
    }
    if (this.snapshot.status === 'opening') return this.previewRows(query, offset, limit, range.columns);
    this.ready();
    const requested = range.columns ?? this.cols.map((c) => c.column.key);
    const columns = requested.map((k) => this.colIndex(k));
    const read = this.idColumn >= 0 && !columns.includes(this.idColumn) ? [...columns, this.idColumn] : columns;
    const view = await this.rowsFor(query, options.signal);
    const revision = this.revision;
    const total = view ? view.length : this.totalRows;
    const end = Math.min(total, offset + limit);
    const rowNumbers = new Uint32Array(Math.max(0, end - offset));
    for (let i = offset; i < end; i++) rowNumbers[i - offset] = view ? view[i]! : i;
    const cells = await this.readCells(rowNumbers, read, options.signal);
    if (options.signal?.aborted) throw new AbortError();
    const rows: DataRow[] = Array.from(rowNumbers, (row, k) => {
      const { s, local, segment } = this.locate(row);
      const record = segment.recordOf(local);
      const all = cells[k]!;
      const out: DataRow = { row, id: this.idColumn >= 0 ? all[read.indexOf(this.idColumn)]! : `${s}:${record}`, record, file: s, cells: columns.length === read.length ? all : all.slice(0, columns.length) };
      const edited = this.edits.rowCells(row);
      if (edited) {
        const marks = columns.map((c, j) => (edited.has(c) ? j : -1)).filter((j) => j >= 0);
        if (marks.length) out.edited = marks;
      }
      return out;
    });
    this.noteMemory();
    // the page is out: read what a search will look in, before someone types
    if (query.searchColumns && !query.search?.trim()) this.prepareSearch(query.searchColumns);
    return { revision, total, offset, columns: requested, rows };
  }

  private prepareSearch(names: string[]) {
    const columns = [...new Set(names.flatMap((name) => this.byKey.get(name) ?? []))].sort((a, b) => a - b);
    // a failure here is not the page's: the search itself reads the file and says what is wrong
    this.keepText(columns, this.lifetime.signal).catch(() => {});
  }

  private previewRows(query: Query, offset: number, limit: number, requested?: string[]): Rows {
    const preview = this.preview;
    if (!preview || query.filters?.length || query.sort?.length || query.search) {
      return { revision: this.revision, total: 0, offset, columns: [], rows: [], partial: true };
    }
    const keys = requested ?? preview.columns.map((c) => c.key);
    const at = keys.map((k) => preview.columns.findIndex((c) => c.key === k));
    const rows = preview.rows.slice(offset, offset + limit).map((cells, k): DataRow => ({ row: offset + k, id: `0:${offset + k + 1}`, record: offset + k + 1, file: 0, cells: at.map((i) => (i >= 0 ? (cells[i] ?? '') : '')) }));
    return { revision: this.revision, total: preview.rows.length, offset, columns: keys, rows, partial: true };
  }

  // ---- summaries --------------------------------------------------------------------------------------------

  async stats(column: string, query: Query, options: RequestOptions & { unique?: boolean; meanScale?: number } = {}): Promise<Stats & { revision: number }> {
    this.ready();
    const c = this.colIndex(column);
    const col = this.cols[c]!;
    const data = await this.columnData(c, options.signal);
    const view = await this.rowsFor(query, options.signal);
    this.noteMemory();
    const n = view ? view.length : this.totalRows;
    const slicer = new Slicer(options.signal);
    const exact = col.spec.type === 'integer' || col.spec.type === 'decimal';
    const float = col.spec.type === 'number';
    const scale = col.spec.type === 'decimal' ? col.spec.scale : 0;
    const order = comparator(data, 'asc', 'code');
    let count = 0;
    let missing = 0;
    let invalid = 0;
    let small = 0;
    let total = 0n;
    const plain = [0, 0];
    const shrunk = [0, 0];
    let minRow = -1;
    let maxRow = -1;
    let trueCount = 0;
    let unique: Set<unknown> | undefined;
    if (options.unique) {
      this.budget.reserve(n * 64, 'the distinct values');
      unique = new Set();
    }
    try {
      for (let i = 0; i < n; i++) {
        const row = view ? view[i]! : i;
        if (!isPresent(data, row)) {
          if (valueState(data, row) === 'invalid') invalid++;
          else missing++;
        } else {
          count++;
          if (minRow < 0 || order(row, minRow) < 0) minRow = row;
          if (maxRow < 0 || order(row, maxRow) > 0) maxRow = row;
          const key = data.keys[row]!;
          if (unique) unique.add(key);
          if (data.kind === 'bool') trueCount += key as number;
          else if (exact) {
            if (typeof key === 'bigint') total += key;
            else {
              // add while the running sum is still exact; otherwise move it to the BigInt total first
              const next = small + (key as number);
              if (Number.isSafeInteger(next)) small = next;
              else {
                total += BigInt(small);
                small = key as number;
              }
            }
          } else if (float) {
            addTo(plain, key as number);
            addTo(shrunk, (key as number) * SHRINK);
          }
        }
        if ((i & 0xffff) === 0xffff) await slicer.tick();
      }
    } finally {
      if (options.unique) this.budget.release(n * 64);
    }
    const out: Stats & { revision: number } = {
      revision: this.revision,
      count,
      missing,
      invalid,
      min: minRow >= 0 ? await this.cellText(minRow, c) : null,
      max: maxRow >= 0 ? await this.cellText(maxRow, c) : null,
      sum: null,
      mean: null,
    };
    if (exact) {
      const sum = total + BigInt(small);
      out.sum = formatScaled(sum, scale);
      if (count > 0) {
        const meanScale = options.meanScale ?? 6;
        out.mean = formatScaled(meanScaled(sum, count, scale, meanScale), meanScale);
      }
    } else if (float) {
      out.sum = floatResult(plain[0]! + plain[1]!, shrunk[0]! + shrunk[1]!, count, false);
      if (count > 0) out.mean = floatResult(plain[0]! + plain[1]!, shrunk[0]! + shrunk[1]!, count, true);
    }
    if (data.kind === 'bool') out.trueCount = trueCount;
    if (unique) out.unique = unique.size;
    return out;
  }

  async aggregate(spec: AggregateSpec, query: Query, options: RequestOptions = {}): Promise<{ revision: number; groups: AggregateRow[]; truncated: boolean }> {
    this.ready();
    const g = this.colIndex(spec.groupBy);
    const measures = spec.measures ?? [{ column: spec.groupBy, fn: 'count' as const }];
    const mCols = measures.map((m) => this.colIndex(m.column));
    const groupData = await this.columnData(g, options.signal);
    const measureData = await Promise.all(mCols.map((c) => this.columnData(c, options.signal)));
    const view = await this.rowsFor(query, options.signal);
    this.noteMemory();
    const n = view ? view.length : this.totalRows;
    const limit = Math.min(spec.limit ?? 1000, MAX_GROUPS);
    interface Group {
      first: number;
      count: number;
      sums: Array<{ small: number; big: bigint; float: number[]; shrunk: number[]; n: number }>;
      min: number[];
      max: number[];
    }
    const groups = new Map<unknown, Group>();
    const slicer = new Slicer(options.signal);
    const orders = measureData.map((d) => comparator(d, 'asc', 'code'));
    for (let i = 0; i < n; i++) {
      const row = view ? view[i]! : i;
      const key = isPresent(groupData, row) ? groupData.keys[row]! : '';
      let group = groups.get(key);
      if (!group) {
        if (groups.size >= MAX_GROUPS) throw new DataError('limit-groups', `more than ${MAX_GROUPS} groups; group by a column with fewer distinct values`, { column: spec.groupBy });
        group = { first: row, count: 0, sums: measures.map(() => ({ small: 0, big: 0n, float: [0, 0], shrunk: [0, 0], n: 0 })), min: measures.map(() => -1), max: measures.map(() => -1) };
        groups.set(key, group);
      }
      group.count++;
      measures.forEach((m, k) => {
        const data = measureData[k]!;
        if (m.fn === 'count' || !isPresent(data, row)) return;
        const sum = group!.sums[k]!;
        const value = data.keys[row]! as number | bigint;
        sum.n++;
        if (typeof value === 'bigint') sum.big += value;
        else if (data.kind === 'num') {
          if (this.cols[mCols[k]!]!.spec.type === 'number') {
            addTo(sum.float, value);
            addTo(sum.shrunk, value * SHRINK);
          }
          else {
            const next = sum.small + value;
            if (Number.isSafeInteger(next)) sum.small = next;
            else {
              sum.big += BigInt(sum.small);
              sum.small = value;
            }
          }
        }
        if (group!.min[k]! < 0 || orders[k]!(row, group!.min[k]!) < 0) group!.min[k] = row;
        if (group!.max[k]! < 0 || orders[k]!(row, group!.max[k]!) > 0) group!.max[k] = row;
      });
      if ((i & 0xffff) === 0xffff) await slicer.tick();
    }
    const entries = [...groups];
    if (spec.order) {
      // by the grouped value, with the rows that have none last
      const byKey = ([a]: [unknown, Group], [b]: [unknown, Group]) =>
        a === b ? 0 : a === '' ? 1 : b === '' ? -1 : typeof a === 'string' ? a.localeCompare(b as string) : (a as number) < (b as number) ? -1 : 1;
      // with nothing measured, the largest group is the one with the most rows
      const larger = spec.order !== 'value' ? null : this.largerGroup(measures[0]?.fn ?? 'count', measures.length ? this.cols[mCols[0]!]!.spec.type : 'text', orders[0]!);
      entries.sort((a, b) => (larger ? larger(a[1], b[1]) : 0) || byKey(a, b));
    }
    const truncated = entries.length > limit;
    const kept = entries.slice(0, limit).map(([, group]) => group);
    const rows: AggregateRow[] = [];
    for (const group of kept) {
      const values: Array<string | null> = [];
      for (let k = 0; k < measures.length; k++) {
        const m = measures[k]!;
        const colSpec = this.cols[mCols[k]!]!.spec;
        const sum = group.sums[k]!;
        const scale = colSpec.type === 'decimal' ? colSpec.scale : 0;
        if (m.fn === 'count') values.push(String(group.count));
        else if (sum.n === 0) values.push(null);
        else if (m.fn === 'min') values.push(await this.cellText(group.min[k]!, mCols[k]!));
        else if (m.fn === 'max') values.push(await this.cellText(group.max[k]!, mCols[k]!));
        else if (colSpec.type === 'number') values.push(floatResult(sum.float[0]! + sum.float[1]!, sum.shrunk[0]! + sum.shrunk[1]!, sum.n, m.fn === 'mean'));
        else if (colSpec.type === 'integer' || colSpec.type === 'decimal') {
          const total = sum.big + BigInt(sum.small);
          values.push(m.fn === 'sum' ? formatScaled(total, scale) : formatScaled(meanScaled(total, sum.n, scale, 6), 6));
        } else values.push(null);
      }
      rows.push({ key: await this.cellText(group.first, g), count: group.count, values });
    }
    return { revision: this.revision, groups: rows, truncated };
  }

  /** Compares two groups by a measure, exactly: below zero when `a` is the larger. A group with no value comes last. */
  private largerGroup(fn: 'count' | 'sum' | 'mean' | 'min' | 'max', type: ColumnType, rowOrder: (a: number, b: number) => number) {
    type Totals = { count: number; sums: Array<{ small: number; big: bigint; float: number[]; n: number }>; min: number[]; max: number[] };
    return (a: Totals, b: Totals): number => {
      if (fn === 'count') return b.count - a.count;
      const x = a.sums[0]!;
      const y = b.sums[0]!;
      if (x.n === 0 || y.n === 0) return x.n === y.n ? 0 : x.n === 0 ? 1 : -1;
      if (fn === 'min') return -rowOrder(a.min[0]!, b.min[0]!);
      if (fn === 'max') return -rowOrder(a.max[0]!, b.max[0]!);
      if (type === 'number') {
        const over = fn === 'mean';
        return (y.float[0]! + y.float[1]!) / (over ? y.n : 1) - (x.float[0]! + x.float[1]!) / (over ? x.n : 1);
      }
      // totals of whole units; two means are compared by multiplying across, so nothing is rounded
      const left = (x.big + BigInt(x.small)) * BigInt(fn === 'mean' ? y.n : 1);
      const right = (y.big + BigInt(y.small)) * BigInt(fn === 'mean' ? x.n : 1);
      return left > right ? -1 : left < right ? 1 : 0;
    };
  }

  /** One column's values as numbers, in the order of the rows a query matches (NaN where missing or not a number). With `whole`, a decimal is its whole units of the last place, not divided by its scale. */
  private async numbers(name: string, view: Uint32Array | null, signal?: AbortSignal, whole = false): Promise<Float64Array> {
    const c = this.colIndex(name);
    const type = this.cols[c]!.spec.type;
    if (type === 'text') throw new DataError('invalid-query', `the column "${name}" is text; a chart needs numbers, dates or true and false`, { column: name });
    const data = await this.columnData(c, signal);
    const n = view ? view.length : this.totalRows;
    const out = new Float64Array(n);
    const slicer = new Slicer(signal);
    const div = type === 'decimal' && !whole ? 10 ** this.cols[c]!.spec.scale : 1;
    for (let i = 0; i < n; i++) {
      const row = view ? view[i]! : i;
      if (!isPresent(data, row)) out[i] = NaN;
      else if (data.kind === 'num') out[i] = data.keys[row]! / div;
      else if (data.kind === 'big') out[i] = Number(data.keys[row]!) / div;
      else out[i] = data.keys[row] as number;
      if ((i & 0x3ffff) === 0x3ffff) await slicer.tick();
    }
    return out;
  }

  /** The whole units of a column kept as BigInts, for the rows a query matches (`null` where there is no value). */
  private async bigUnits(data: Extract<ColumnData, { kind: 'big' }>, view: Uint32Array | null, signal?: AbortSignal): Promise<Array<bigint | null>> {
    const n = view ? view.length : this.totalRows;
    const out = new Array<bigint | null>(n);
    const slicer = new Slicer(signal);
    for (let i = 0; i < n; i++) {
      const row = view ? view[i]! : i;
      out[i] = isPresent(data, row) ? data.keys[row]! : null;
      if ((i & 0x3ffff) === 0x3ffff) await slicer.tick();
    }
    return out;
  }

  /** Counts the missing and the invalid values among the rows a query matches. */
  private countStates(data: ColumnData, view: Uint32Array | null): { missing: number; invalid: number } {
    const n = view ? view.length : this.totalRows;
    let missing = 0;
    let invalid = 0;
    for (let i = 0; i < n; i++) {
      const row = view ? view[i]! : i;
      if (isPresent(data, row)) continue;
      if (valueState(data, row) === 'invalid') invalid++;
      else missing++;
    }
    return { missing, invalid };
  }

  async chart(spec: ChartSpec, query: Query, options: RequestOptions = {}): Promise<ChartResult> {
    this.ready();
    const view = await this.rowsFor(query, options.signal);
    const revision = this.revision;
    // What a chart builds on top of the columns is counted against the budget: one number array per column it reads,
    // and for a scatter the list of usable rows.
    const n = view ? view.length : this.totalRows;
    const arrays = spec.kind === 'series' || spec.kind === 'scatter' ? 2 : spec.kind === 'histogram' ? 1 : spec.volume ? 6 : 5;
    const extra = spec.kind === 'scatter' ? n * 8 : spec.kind === 'ohlc' ? n * 24 : 0;
    const bytes = n * 8 * arrays + extra + 1024 * 1024;
    try {
      this.budget.reserve(bytes, 'the chart');
    } catch (error) {
      if (error instanceof MemoryBudgetError) throw new DataError('memory', `this chart does not fit in the memory budget: ${error.message}`);
      throw error;
    }
    try {
      switch (spec.kind) {
        case 'series': {
          const [x, y] = [await this.numbers(spec.x, view, options.signal), await this.numbers(spec.y, view, options.signal)];
          return { kind: 'series', revision, ...downsample(x, y, Math.min(spec.buckets ?? 600, MAX_BUCKETS)) };
        }
        case 'histogram': {
          const c = this.colIndex(spec.column);
          const column = this.cols[c]!.spec;
          const data = await this.columnData(c, options.signal);
          const bins = Math.min(spec.bins ?? 20, MAX_BINS);
          // Whole numbers and decimals are binned as whole units of their last place, so a bin's edges are values the column can have
          // and the filter that chooses it selects exactly the rows counted. A column whose values pass what a double holds (kept as BigInts)
          // is binned on the BigInts themselves.
          const whole = column.type === 'integer' || column.type === 'decimal';
          const scale = column.type === 'decimal' ? column.scale : 0;
          const binned =
            whole && data.kind === 'big'
              ? gridHistogram(await this.bigUnits(data, view, options.signal), bins, scale, true)
              : column.type === 'date' || (whole && data.kind === 'num')
                ? gridHistogram(await this.numbers(spec.column, view, options.signal, true), bins, scale, column.type !== 'date')
                : histogram(await this.numbers(spec.column, view, options.signal), bins);
          // missing and invalid are counted among the rows the query matches, and each value is counted once
          return { kind: 'histogram', revision, ...binned, ...this.countStates(data, view) };
        }
        case 'scatter': {
          const [x, y] = [await this.numbers(spec.x, view, options.signal), await this.numbers(spec.y, view, options.signal)];
          return { kind: 'scatter', revision, ...sample(x, y, Math.min(spec.limit ?? 2000, MAX_SCATTER)) };
        }
        case 'ohlc': {
          if (spec.timeZone && spec.timeZone !== 'UTC' && !isValidTimeZone(spec.timeZone)) throw new DataError('invalid-query', `"${spec.timeZone}" is not a time zone`, { column: spec.time });
          const input = {
            time: await this.numbers(spec.time, view, options.signal),
            open: await this.numbers(spec.open, view, options.signal),
            high: await this.numbers(spec.high, view, options.signal),
            low: await this.numbers(spec.low, view, options.signal),
            close: await this.numbers(spec.close, view, options.signal),
            volume: spec.volume ? await this.numbers(spec.volume, view, options.signal) : undefined,
          };
          return { kind: 'ohlc', revision, ...candles(input, spec.bucket, spec.timeZone ?? 'UTC') };
        }
      }
    } finally {
      this.budget.release(bytes);
    }
  }

  // ---- types ------------------------------------------------------------------------------------------------

  private typeQueue: Promise<unknown> = Promise.resolve();
  private typesPending = 0;

  /**
   * Changes made together finish in the order they were asked for. A lone change starts at once, as it always did, so an edit
   * being read at the time still sees the type change and is refused.
   */
  setColumnType(column: string, spec: ColumnSpec | ColumnType): Promise<void> {
    const run = () => this.changeColumnType(column, spec);
    const started = this.typesPending++ === 0 ? run() : this.typeQueue.then(run);
    const done = started.finally(() => {
      this.typesPending--;
    });
    this.typeQueue = done.catch(() => undefined);
    return done;
  }

  private async changeColumnType(column: string, spec: ColumnSpec | ColumnType): Promise<void> {
    this.ready();
    const c = this.colIndex(column);
    const col = this.cols[c]!;
    const resolved = resolveSpec(spec);
    // Read before anything changes, so no query in between sees the column half changed. Only a decimal needs its first rows.
    const n = resolved.type === 'decimal' ? Math.min(this.options.sampleRows ?? 1000, this.totalRows) : 0;
    const samples = n > 0 ? (await this.readCells(Array.from({ length: n }, (_, i) => i), [c])).map((row) => row[0]!) : [];
    col.spec = resolved;
    col.column = { ...col.column, type: resolved.type };
    delete col.column.scale;
    delete col.column.timeZone;
    if (resolved.type === 'decimal') col.column.scale = resolved.scale;
    if (resolved.type === 'decimal') this.fitColumn(col, samples);
    else if (col.column.suggestion?.type === resolved.type) delete col.column.suggestion; // taken, so no longer a suggestion
    if (resolved.timeZone) col.column.timeZone = resolved.timeZone;
    col.version++;
    this.cache.drop(c);
    delete this.warnings[col.column.key];
    this.warnings = { ...this.warnings };
    this.revision++;
    this.publish();
  }

  // ---- edits ------------------------------------------------------------------------------------------------

  /** Edits, undo and redo run one at a time, so each is read, checked and committed against the data the one before left. */
  private editQueue: Promise<unknown> = Promise.resolve();
  private serial<T>(run: () => Promise<T>): Promise<T> {
    const next = this.editQueue.then(run);
    this.editQueue = next.catch(() => undefined);
    return next;
  }

  readonly edit = {
    apply: (patches: Patch[], options: { revision?: number } = {}): Promise<EditResult> => this.serial(() => this.applyEdits(patches, options)),
    undo: (): Promise<EditResult> =>
      this.serial(async () => {
        this.ready();
        const changes = this.edits.undo();
        if (changes) this.afterEdit(changes);
        return { revision: this.revision, applied: changes?.length ?? 0 };
      }),
    redo: (): Promise<EditResult> =>
      this.serial(async () => {
        this.ready();
        const changes = this.edits.redo();
        if (changes) this.afterEdit(changes);
        return { revision: this.revision, applied: changes?.length ?? 0 };
      }),
  };

  private async applyEdits(patches: Patch[], options: { revision?: number }): Promise<EditResult> {
    this.ready();
    if (options.revision !== undefined && options.revision !== this.revision) {
      throw new DataError('stale', `these edits were made against revision ${options.revision}, and the data is now at ${this.revision}`);
    }
    const startedAt = this.revision;
    const rows = patches.map((p) => p.row);
    const columns = patches.map((p) => this.colIndex(p.column));
    const distinct = columns.filter((c, k, all) => all.indexOf(c) === k);
    for (const [k, p] of patches.entries()) {
      if (!Number.isInteger(p.row) || p.row < 0 || p.row >= this.totalRows) throw new DataError('invalid-edit', `there is no row ${p.row}`, { column: p.column });
      if (typeof p.value !== 'string') throw new DataError('invalid-edit', 'an edit must be text', { column: p.column });
      if (p.value.length > 1024 * 1024) throw new DataError('invalid-edit', 'an edited value is longer than 1 MB', { column: p.column });
      if (this.cols[columns[k]!]!.virtual) throw new DataError('invalid-edit', `"${p.column}" is not stored in the file and cannot be edited`, { column: p.column });
    }
    const current = await this.readCells(rows, distinct);
    // the cells were read a moment ago: if anything changed the data since (a column type, an undo), they may not be what the edit is based on
    if (this.revision !== startedAt) throw new DataError('stale', `the data changed while these edits were being checked: it is now at revision ${this.revision}`);
    const changes: Change[] = [];
    for (const [k, p] of patches.entries()) {
      const before = current[k]![distinct.indexOf(columns[k]!)]!;
      if (p.expected !== undefined && p.expected !== before) throw new DataError('stale', `the cell changed since it was shown: it is now "${before}"`, { column: p.column });
      changes.push({ row: p.row, column: columns[k]!, before, after: p.value, beforeIsOriginal: this.edits.get(p.row, columns[k]!) === undefined });
    }
    try {
      this.edits.apply(changes);
    } catch (error) {
      if (error instanceof MemoryBudgetError) throw new DataError('memory', `these edits do not fit in the memory budget: ${error.message}`);
      throw error;
    }
    this.afterEdit(changes);
    return { revision: this.revision, applied: changes.length };
  }

  /** Keeps built columns and cached views honest after cells changed. */
  private afterEdit(changes: Change[]) {
    const touched = new Set(changes.map((c) => c.column));
    for (const c of touched) this.cols[c]!.version++;
    this.editEpoch++;
    for (const c of touched) {
      const data = this.cache.get(c);
      if (!data) continue;
      const spec = this.cols[c]!.spec;
      // `after` is the text the cell now has: for an undo it is the text the file has
      const ok = changes.every((change) => change.column !== c || patchColumn(data, spec, change.row, change.after));
      if (!ok) this.cache.drop(c);
    }
    this.revision++;
    this.publish();
  }

  // ---- export -----------------------------------------------------------------------------------------------

  export(query: Query, options: ExportOptions = {}): ReadableStream<Uint8Array> {
    this.ready();
    const format = options.format ?? 'csv';
    const mode = options.mode ?? 'safe';
    const delimiter = options.delimiter ?? ',';
    const keys = options.columns ?? this.cols.map((c) => c.column.key);
    const columns = keys.map((k) => this.colIndex(k));
    const encoder = new TextEncoder();
    const revision = this.revision;
    const signal = options.signal;
    const own = new AbortController();
    let view: Uint32Array | null | undefined;
    let position = 0;
    let started = false;
    const PAGE = 2000;
    return new ReadableStream<Uint8Array>({
      pull: async (controller) => {
        try {
          if (signal?.aborted || own.signal.aborted) throw new AbortError();
          this.check();
          if (this.revision !== revision) throw new DataError('stale', 'the data changed while it was being exported');
          if (view === undefined) view = await this.rowsFor(query, signal);
          const total = view ? view.length : this.totalRows;
          let text = '';
          if (!started) {
            started = true;
            if (format === 'csv') {
              if (options.bom ?? mode === 'safe') text += '\uFEFF';
              text += csvLine(columns.map((c) => this.cols[c]!.column.header), mode, delimiter);
            } else text += '[';
          }
          const end = Math.min(total, position + PAGE);
          const rows = new Uint32Array(end - position);
          for (let i = position; i < end; i++) rows[i - position] = view ? view[i]! : i;
          const cells = rows.length ? await this.readCells(rows, columns, signal) : [];
          if (this.revision !== revision) throw new DataError('stale', 'the data changed while it was being exported');
          for (let k = 0; k < cells.length; k++) {
            if (format === 'csv') text += csvLine(cells[k]!, mode, delimiter);
            else {
              const fields = cells[k]!.map((value, j) => `${JSON.stringify(this.cols[columns[j]!]!.column.key)}:${jsonValue(value, this.cols[columns[j]!]!.spec.type)}`);
              text += `${position + k > 0 ? ',\n' : '\n'}{${fields.join(',')}}`;
            }
          }
          position = end;
          if (position >= total) {
            if (format === 'json') text += total > 0 ? '\n]\n' : ']\n';
            controller.enqueue(encoder.encode(text));
            controller.close();
          } else controller.enqueue(encoder.encode(text));
        } catch (error) {
          controller.error(error);
        }
      },
      cancel: () => own.abort(),
    });
  }

  // ---- end --------------------------------------------------------------------------------------------------

  private dropAll() {
    this.columnFlights.abortAll();
    this.viewFlights.abortAll();
    this.textFlights.abortAll();
    this.lastSearch = null;
    for (const key of [...this.views.keys()]) this.dropView(key);
    this.cache.clear();
    this.edits.clear();
    for (const s of this.segments) this.releaseSegment(s);
    this.segments = [];
    this.rowStarts = [0];
    this.cols = [];
    this.byKey.clear();
    this.preview = null;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.lifetime.abort();
    this.dropAll();
    this.offPressure();
    this.listeners.clear();
  }
}

function uniqueKeysOf(names: string[]): string[] {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  return names.map((n, i) => (counts.get(n) === 1 ? n : `${n}#${i}`));
}

