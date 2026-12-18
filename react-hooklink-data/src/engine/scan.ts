// Finding where each record starts, without turning the file into one string. Plain classes over byte
// chunks, so the same code runs in a worker, in Node and in tests, and gives the same answer however the
// file is cut into chunks.
import type { MemoryBudget } from './budget';
import { NumberList, Slicer } from './bytes';
import { AbortError, DataError } from './errors';
import { DEFAULT_LIMITS, type Limits } from './limits';

export const NL = 10;
export const CR = 13;
export const QUOTE = 34;
export const COMMA = 44;
const BACKSLASH = 92;
const LBRACE = 123;
const RBRACE = 125;
const LBRACKET = 91;
const RBRACKET = 93;

export type Kind = 'csv' | 'ndjson' | 'json';

export interface IndexOptions {
  limits?: Partial<Limits>;
  delimiter?: number;
  budget?: MemoryBudget;
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
  sliceMs?: number;
  /** Used in messages. */
  file?: string;
}

interface IndexerOptions {
  limits: Limits;
  startOffset: number;
  budget?: MemoryBudget;
  file?: string;
}

export interface CsvIndex {
  kind: 'csv';
  offsets: Float64Array;
  rows: number;
  delimiter: number;
  /** Field count of the first record. */
  headerFields: number;
  /** Numbers of the records with a different field count from the header (record 0 is the header). */
  ragged: Uint32Array;
  raggedCount: number;
  blank: number;
  /** The record where a quote opened and never closed, or -1. */
  unclosedQuoteRecord: number;
}
export interface NdjsonIndex {
  kind: 'ndjson';
  offsets: Float64Array;
  rows: number;
  blank: number;
}
export interface JsonIndex {
  kind: 'json';
  offsets: Float64Array;
  lengths: Uint32Array;
  rows: number;
  truncated: boolean;
  sawPrimitive: boolean;
  trailingData: boolean;
}
export type FileIndex = CsvIndex | NdjsonIndex | JsonIndex;

function recordTooLong(limits: Limits, file?: string, row?: number) {
  return new DataError('limit-record', `a record is longer than ${limits.maxRecordBytes} bytes`, { file, row });
}

/** CSV, TSV and other delimiters. A quote only opens a quoted field at the start of a field. */
export class CsvIndexer {
  private readonly starts: NumberList<Float64Array>;
  private state = 0; // 0 field start, 1 plain field, 2 inside quotes, 3 after a closing quote
  private cols = 0;
  private headerFields = -1;
  private readonly ragged: NumberList<Uint32Array>;
  private raggedCount = 0;
  private blank = 0;
  private recordNumber = 0;
  private recordStart: number;
  private open = false;
  private lastByte = 0;
  private notCsvChecked = false;

  constructor(
    private readonly size: number,
    private readonly delimiter: number,
    private readonly o: IndexerOptions,
  ) {
    this.starts = new NumberList(Float64Array, o.budget, 'the row positions');
    this.ragged = new NumberList(Uint32Array, o.budget, 'the list of malformed records', 256);
    this.recordStart = o.startOffset;
    if (size > o.startOffset) {
      this.starts.push(o.startOffset);
      this.open = true;
    }
  }

  push(chunk: Uint8Array, base: number) {
    const { delimiter, size } = this;
    const { limits } = this.o;
    let state = this.state;
    let cols = this.cols;
    for (let i = Math.max(0, this.o.startOffset - base); i < chunk.length; i++) {
      const c = chunk[i]!;
      if (state === 2) {
        if (c === QUOTE) state = 3;
        continue;
      }
      if (state === 3 && c === QUOTE) {
        state = 2;
        continue;
      }
      if (state === 0 && c === QUOTE) {
        state = 2;
        continue;
      }
      if (c === delimiter) {
        state = 0;
        if (++cols >= limits.maxColumns) {
          throw new DataError('limit-columns', `more than ${limits.maxColumns} columns`, { file: this.o.file, row: this.recordNumber });
        }
      } else if (c === NL) {
        const at = base + i;
        const before = i > 0 ? chunk[i - 1]! : this.lastByte;
        if (at - this.recordStart > limits.maxRecordBytes) throw recordTooLong(limits, this.o.file, this.recordNumber);
        if (at === this.recordStart || (at === this.recordStart + 1 && before === CR)) {
          // An empty line is not a record.
          this.starts.pop();
          this.blank++;
          this.open = false;
        } else {
          this.endRecord(cols);
        }
        cols = 0;
        state = 0;
        const next = at + 1;
        this.recordStart = next;
        if (next < size) {
          this.starts.push(next);
          this.open = true;
        }
      } else {
        state = 1;
      }
    }
    if (chunk.length > 0) this.lastByte = chunk[chunk.length - 1]!;
    this.state = state;
    this.cols = cols;
    if (this.open && base + chunk.length - this.recordStart > limits.maxRecordBytes) {
      throw recordTooLong(limits, this.o.file, this.recordNumber);
    }
  }

  private endRecord(cols: number) {
    const fields = cols + 1;
    if (this.headerFields < 0) this.headerFields = fields;
    else if (fields !== this.headerFields) {
      this.raggedCount++;
      this.ragged.push(this.recordNumber);
    }
    this.recordNumber++;
    this.open = false;
    if (!this.notCsvChecked && this.recordNumber === this.o.limits.notCsvSample) this.checkNotCsv();
  }

  private checkNotCsv() {
    this.notCsvChecked = true;
    if (this.raggedCount * 2 > this.recordNumber) {
      throw new DataError('not-csv', 'this does not look like CSV: most records have a different number of fields from the first', { file: this.o.file });
    }
  }

  finish(): CsvIndex {
    let unclosedQuoteRecord = -1;
    if (this.open) {
      const length = this.size - this.recordStart;
      if (length === 0 || (length === 1 && this.lastByte === CR)) {
        this.starts.pop();
        this.blank++;
      } else {
        if (this.state === 2) unclosedQuoteRecord = this.recordNumber;
        this.endRecord(this.cols);
      }
      this.open = false;
    }
    if (!this.notCsvChecked && this.recordNumber >= 3) this.checkNotCsv();
    const offsets = this.starts.finish();
    return {
      kind: 'csv',
      offsets,
      rows: offsets.length,
      delimiter: this.delimiter,
      headerFields: this.headerFields,
      ragged: this.ragged.finish(),
      raggedCount: this.raggedCount,
      blank: this.blank,
      unclosedQuoteRecord,
    };
  }

  discard() {
    this.starts.discard();
    this.ragged.discard();
  }
}

/** One JSON value per line. Blank lines are counted, not stored. */
export class LineIndexer {
  private readonly starts: NumberList<Float64Array>;
  private lineStart: number;
  private lastByte = 0;
  private blank = 0;

  constructor(
    private readonly size: number,
    private readonly o: IndexerOptions,
  ) {
    this.starts = new NumberList(Float64Array, o.budget, 'the row positions');
    this.lineStart = o.startOffset;
  }

  push(chunk: Uint8Array, base: number) {
    let i = Math.max(0, this.lineStart - base);
    for (;;) {
      const j = chunk.indexOf(NL, i);
      if (j === -1) break;
      const at = base + j;
      const before = j > 0 ? chunk[j - 1]! : this.lastByte;
      if (at - this.lineStart > this.o.limits.maxRecordBytes) throw recordTooLong(this.o.limits, this.o.file, this.starts.length);
      if (at > this.lineStart && !(at === this.lineStart + 1 && before === CR)) this.starts.push(this.lineStart);
      else this.blank++;
      this.lineStart = at + 1;
      i = j + 1;
    }
    if (chunk.length > 0) this.lastByte = chunk[chunk.length - 1]!;
    if (base + chunk.length - this.lineStart > this.o.limits.maxRecordBytes) throw recordTooLong(this.o.limits, this.o.file, this.starts.length);
  }

  finish(): NdjsonIndex {
    if (this.lineStart < this.size) {
      const tail = this.size - this.lineStart;
      if (tail === 1 && this.lastByte === CR) this.blank++;
      else this.starts.push(this.lineStart);
    }
    const offsets = this.starts.finish();
    return { kind: 'ndjson', offsets, rows: offsets.length, blank: this.blank };
  }

  discard() {
    this.starts.discard();
  }
}

/** A JSON array of objects: finds each element by tracking brackets and strings. */
export class JsonArrayIndexer {
  private readonly starts: NumberList<Float64Array>;
  private readonly lengths: NumberList<Uint32Array>;
  private depth = 0;
  private inString = false;
  private escaped = false;
  private recordStart = -1;
  private began = false;
  private sawPrimitive = false;
  private afterEnd = false;

  constructor(
    _size: number,
    private readonly o: IndexerOptions,
  ) {
    this.starts = new NumberList(Float64Array, o.budget, 'the row positions');
    this.lengths = new NumberList(Uint32Array, o.budget, 'the record lengths');
  }

  push(chunk: Uint8Array, base: number) {
    const { limits } = this.o;
    let { depth, inString, escaped, recordStart } = this;
    for (let i = Math.max(0, this.o.startOffset - base); i < chunk.length; i++) {
      const c = chunk[i]!;
      if (inString) {
        if (escaped) escaped = false;
        else if (c === BACKSLASH) escaped = true;
        else if (c === QUOTE) inString = false;
        continue;
      }
      if (c === 32 || c === NL || c === CR || c === 9) continue;
      if (!this.began) {
        if (c !== LBRACKET) throw new DataError('format', 'this is not a JSON array of records: it should start with [ (for one record per line, use .ndjson or .jsonl)', { file: this.o.file });
        this.began = true;
        depth = 1;
        continue;
      }
      if (depth === 0) {
        this.afterEnd = true;
        continue;
      }
      if (c === QUOTE) {
        inString = true;
        if (depth === 1) this.sawPrimitive = true;
      } else if (c === LBRACE || c === LBRACKET) {
        depth++;
        if (depth === 2) recordStart = base + i;
        else if (depth - 1 > limits.maxJsonDepth) {
          throw new DataError('limit-depth', `nested deeper than ${limits.maxJsonDepth}`, { file: this.o.file, row: this.starts.length });
        }
      } else if (c === RBRACE || c === RBRACKET) {
        depth--;
        if (depth === 1 && recordStart >= 0) {
          if (base + i + 1 - recordStart > limits.maxRecordBytes) throw recordTooLong(limits, this.o.file, this.starts.length);
          this.starts.push(recordStart);
          this.lengths.push(base + i + 1 - recordStart);
          recordStart = -1;
        }
      } else if (depth === 1 && c !== COMMA) {
        this.sawPrimitive = true;
      }
    }
    this.depth = depth;
    this.inString = inString;
    this.escaped = escaped;
    this.recordStart = recordStart;
    if (recordStart >= 0 && base + chunk.length - recordStart > limits.maxRecordBytes) {
      throw recordTooLong(limits, this.o.file, this.starts.length);
    }
  }

  finish(): JsonIndex {
    if (!this.began) throw new DataError('format', 'this is not a JSON array of records: it should start with [ (for one record per line, use .ndjson or .jsonl)', { file: this.o.file });
    const offsets = this.starts.finish();
    return {
      kind: 'json',
      offsets,
      lengths: this.lengths.finish(),
      rows: offsets.length,
      truncated: this.depth !== 0,
      sawPrimitive: this.sawPrimitive,
      trailingData: this.afterEnd,
    };
  }

  discard() {
    this.starts.discard();
    this.lengths.discard();
  }
}

/** The byte order mark at the start of a UTF-8 file is skipped. */
export async function bomLength(blob: Blob): Promise<number> {
  if (blob.size < 3) return 0;
  const head = new Uint8Array(await blob.slice(0, 3).arrayBuffer());
  return head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf ? 3 : 0;
}

/** Reads the whole blob as a stream, handing chunks to an indexer. Cancellable, and kept in slices. */
export async function indexBlob(blob: Blob, kind: Kind, options: IndexOptions = {}): Promise<FileIndex> {
  const { signal, onProgress, budget, file } = options;
  const limits = { ...DEFAULT_LIMITS, ...options.limits };
  const size = blob.size;
  const settings: IndexerOptions = { limits, startOffset: await bomLength(blob), budget, file };
  const delimiter = options.delimiter ?? COMMA;
  const indexer = kind === 'csv' ? new CsvIndexer(size, delimiter, settings) : kind === 'ndjson' ? new LineIndexer(size, settings) : new JsonArrayIndexer(size, settings);

  const reader = blob.stream().getReader();
  const slicer = new Slicer(signal, options.sliceMs);
  let base = 0;
  let lastProgress = performance.now();
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      if (signal?.aborted) throw new AbortError();
      indexer.push(value, base);
      base += value.length;
      const now = performance.now();
      if (onProgress && now - lastProgress > 100) {
        onProgress(size === 0 ? 1 : base / size);
        lastProgress = now;
      }
      await slicer.tick();
    }
    const result = indexer.finish();
    onProgress?.(1);
    return result;
  } catch (error) {
    indexer.discard();
    reader.cancel().catch(() => {});
    throw error;
  }
}
