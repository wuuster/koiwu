// Opening files: what format each one is, its header and columns, which records are not rows, and how the
// columns of several files line up. Nothing is decoded that is not needed to answer those questions.
import type { MemoryBudget } from './budget';
import { NumberList, Slicer } from './bytes';
import { csvFields } from './csv-fields';
import { DataError } from './errors';
import { detectEncoding, detectFormat, kindOf, sniffDelimiter, transcodeUtf16 } from './format';
import { parseRecord, JsonSyntaxError } from './json-record';
import type { Limits } from './limits';
import { indexBlob, type CsvIndex } from './scan';
import { Segment, type Source } from './segment';
import type { FileSummary, Format, Issue, IssueKind, Issues } from '../types';

const MAX_UTF16_BYTES = 64 * 1024 * 1024;
const LINE_CHUNK = 1 << 20;

/** Collects problems: complete counts, and details for the first few thousand only. */
export class IssueCollector {
  readonly items: Issue[] = [];
  readonly counts: Partial<Record<IssueKind, number>> = {};
  capped = false;
  constructor(private readonly cap: number) {}

  /** How many more problems will be kept in full. */
  get room() {
    return Math.max(0, this.cap - this.items.length);
  }

  add(issue: Issue, count = 1) {
    this.counts[issue.kind] = (this.counts[issue.kind] ?? 0) + count;
    if (this.items.length < this.cap) this.items.push(issue);
    else this.capped = true;
  }

  get total() {
    return Object.values(this.counts).reduce((sum, n) => sum + (n ?? 0), 0);
  }

  snapshot(): Issues {
    return { items: this.items.slice(), counts: { ...this.counts }, capped: this.capped };
  }
}

export interface LoadContext {
  limits: Limits;
  budget: MemoryBudget;
  issues: IssueCollector;
  signal: AbortSignal;
  header: boolean;
  delimiter?: string;
  format?: Format;
  sliceMs?: number;
}

export interface Prepared {
  blob: Blob;
  name: string;
  format: Format;
  delimiter: string;
}

/** Works out the encoding, format and delimiter of one file. */
export async function prepareFile(input: Blob & { name?: string }, ctx: Pick<LoadContext, 'delimiter' | 'format'>): Promise<Prepared> {
  const name = input.name || 'data';
  let blob: Blob = input;
  const head = new Uint8Array(await blob.slice(0, 65536).arrayBuffer());
  const encoding = detectEncoding(head);
  if (encoding.unmarkedUtf16) {
    throw new DataError('encoding', `${name} looks like UTF-16 text without a byte order mark; save it as UTF-8, or as UTF-16 with a mark`, { file: name });
  }
  let bytes = head;
  if (encoding.encoding !== 'utf-8') {
    blob = await transcodeUtf16(blob, encoding.encoding, encoding.bom, MAX_UTF16_BYTES, name);
    bytes = new Uint8Array(await blob.slice(0, 65536).arrayBuffer());
  }
  const format = ctx.format ?? detectFormat(name, bytes);
  // a binary file renamed .csv is full of zero bytes, and a text table has next to none (UTF-16 has been dealt with above);
  // one stray zero in a real table is no reason to refuse it
  if ((format === 'csv' || format === 'tsv') && bytes.filter((b) => b === 0).length * 1000 > bytes.length) {
    throw new DataError('not-csv', `${name} does not look like CSV: it has zero bytes`, { file: name });
  }
  const delimiter = format === 'tsv' ? '\t' : format === 'csv' ? sniffDelimiter(bytes, ctx.delimiter) : ',';
  return { blob, name, format, delimiter };
}

export const uniqueKeys = (names: string[]): string[] => {
  const counts = new Map<string, number>();
  for (const n of names) counts.set(n, (counts.get(n) ?? 0) + 1);
  const used = new Set<string>();
  return names.map((name, i) => {
    let key = counts.get(name) === 1 ? name : `${name}#${i}`;
    while (used.has(key)) key = `${key}#${i}`;
    used.add(key);
    return key;
  });
};

/** Indexes one file and finds its header, its rejected records and its columns. */
export async function buildSegment(prepared: Prepared, fileIndex: number, ctx: LoadContext, onProgress?: (fraction: number) => void): Promise<Segment> {
  const { blob, name, format, delimiter } = prepared;
  const { limits, budget, signal } = ctx;
  const index = await indexBlob(blob, kindOf(format), { limits, delimiter: delimiter.charCodeAt(0), budget, signal, onProgress, sliceMs: ctx.sliceMs, file: name });
  const segment = new Segment(blob, name, fileIndex, format, index, ctx.header, limits);
  try {
    await describeSegment(segment, ctx);
  } catch (error) {
    budget.release(segment.memoryBytes); // the index was reserved; nobody will use it now
    throw error;
  }
  return segment;
}

async function describeSegment(segment: Segment, ctx: LoadContext) {
  const { name, file: fileIndex, index } = segment;
  const { limits, budget, issues } = ctx;
  const note = (kind: IssueKind, message: string, record?: number, count = 1, line?: number) => issues.add({ kind, file: fileIndex, message, ...(record === undefined ? {} : { record }), ...(line === undefined ? {} : { line }) }, count);

  if (index.kind === 'csv') {
    if (index.rows === 0) throw new DataError('format', `${name} has no records`, { file: name });
    if (index.blank > 0) note('blank', `${index.blank} empty lines were skipped`, undefined, index.blank);
    if (ctx.header) {
      if (index.unclosedQuoteRecord === 0) throw new DataError('format', `the header row of ${name} has a quote that is never closed`, { file: name, row: 0 });
      const bytes = await segment.recordBytes(0);
      segment.keys = csvFields(bytes, 0, bytes.length, index.delimiter);
    } else {
      segment.keys = Array.from({ length: index.headerFields }, (_, i) => `Column ${i + 1}`);
    }
    if (segment.keys.length > limits.maxColumns) throw new DataError('limit-columns', `more than ${limits.maxColumns} columns`, { file: name });
    const empty = segment.keys.filter((k) => k.trim() === '').length;
    if (empty) note('empty-header', `${empty} column${empty === 1 ? ' has' : 's have'} no header`, undefined, empty);
    segment.keys = segment.keys.map((k, i) => (k.trim() === '' ? `Column ${i + 1}` : k));
    if (new Set(segment.keys).size !== segment.keys.length) {
      const extra = segment.keys.length - new Set(segment.keys).size;
      note('duplicate-header', `${extra} repeated header${extra === 1 ? '' : 's'}; those columns are told apart by position`, undefined, extra);
    }
    // only the problems kept in full are held, with their line, which takes reading the file up to them; the rest are counted
    const kept: Array<{ idx: number; record: number; kind: IssueKind; text: string }> = [];
    const unkept = new Map<IssueKind, { text: string; count: number }>();
    const { room } = issues;
    excludeCsvRecords(segment, index, budget, (idx, record, message) => {
      if (kept.length < room) return void kept.push({ idx, record, ...message });
      unkept.set(message.kind, { text: message.text, count: (unkept.get(message.kind)?.count ?? 0) + 1 });
    });
    const lines = await lineNumbers(segment.blob, kept.map((b) => index.offsets[b.idx]!));
    kept.forEach((b, i) => note(b.kind, b.text, b.record, 1, lines[i]));
    for (const [kind, { text, count }] of unkept) note(kind, text, undefined, count);
  } else {
    await validateJson(segment, ctx, note);
  }
  segment.rows = segment.accepted ? segment.accepted.length : segment.rows;
  if (index.kind === 'json') {
    if (index.truncated) note('truncated', `${name} ends before its JSON array is closed; only the complete records were read`);
    if (index.sawPrimitive) note('loose-value', `${name} contains values in its array that are not objects`);
    if (index.trailingData) note('trailing-data', `${name} has text after the end of its JSON array, which was ignored`);
  }
  if (index.kind === 'ndjson' && index.blank > 0) note('blank', `${index.blank} empty lines were skipped`, undefined, index.blank);
}

/** The line each of these places in the file is on. The places are in the order they come. */
async function lineNumbers(blob: Blob, offsets: number[]): Promise<number[]> {
  const lines: number[] = [];
  let line = 1;
  let read = 0;
  for (const offset of offsets) {
    // a part at a time, so that a large file is not copied into memory at once
    for (; read < offset; read = Math.min(offset, read + LINE_CHUNK)) {
      const bytes = new Uint8Array(await blob.slice(read, Math.min(offset, read + LINE_CHUNK)).arrayBuffer());
      for (let i = bytes.indexOf(10); i >= 0; i = bytes.indexOf(10, i + 1)) line++;
    }
    lines.push(line);
  }
  return lines;
}

/** Records with the wrong number of fields, and a record whose quote never closes, are not rows. */
function excludeCsvRecords(segment: Segment, index: CsvIndex, budget: MemoryBudget, report: (idx: number, record: number, message: { kind: IssueKind; text: string }) => void) {
  const { ragged, unclosedQuoteRecord } = index;
  const first = segment.dataStart;
  const unclosed = unclosedQuoteRecord >= first ? unclosedQuoteRecord : -1;
  let extra = 0;
  if (unclosed >= 0 && !ragged.includes(unclosed)) extra = 1;
  const excluded = ragged.length + extra;
  segment.rejected = excluded;
  if (excluded === 0) return;
  budget.reserve((index.rows - first - excluded) * 4, 'the list of kept records');
  const accepted = new Uint32Array(index.rows - first - excluded);
  let p = 0;
  let at = 0;
  for (let idx = first; idx < index.rows; idx++) {
    while (p < ragged.length && ragged[p]! < idx) p++;
    const bad = (p < ragged.length && ragged[p] === idx) || idx === unclosed;
    if (bad) {
      const record = idx - first + 1;
      report(idx, record, idx === unclosed ? { kind: 'unclosed-quote', text: 'a quote opens in this record and never closes, so it was left out' } : { kind: 'ragged', text: 'this record has a different number of fields from the header, so it was left out' });
    } else accepted[at++] = idx;
  }
  segment.accepted = accepted;
}

/**
 * A record as far as checking it needs: whether it is good and what keys it has. The built-in parser does that about
 * three times as fast, but it rounds numbers, so no cell is read from its result, and it has no limits: a record that
 * could be over one, or that it refuses, goes to `parseRecord`, which also words the error.
 */
function checkRecord(text: string, maxDepth = 64, maxDigits = 1000): unknown {
  // a record no longer than the longest allowed number cannot hold a longer one, and one with no more braces and
  // brackets than the depth allowed cannot be deeper
  let opens = 0;
  if (text.length <= maxDigits) {
    for (let i = 0; i < text.length && opens <= maxDepth; i++) {
      const c = text.charCodeAt(i);
      if (c === 123 || c === 91) opens++;
    }
    if (opens <= maxDepth) {
      try {
        return JSON.parse(text);
      } catch {
        // parsed again below, for the message
      }
    }
  }
  return parseRecord(text, { maxDepth, maxNumberDigits: maxDigits });
}

/** Reads every JSON record once: checks it, notes its keys, and leaves out what is not an object. */
async function validateJson(segment: Segment, ctx: LoadContext, note: (kind: IssueKind, message: string, record?: number, count?: number) => void) {
  const { limits, budget, signal } = ctx;
  const total = segment.rows;
  const rejected = new NumberList(Uint32Array, budget, 'the list of kept records', 256);
  const keys = new Map<string, true>();
  // the record, or the error that refused it
  let current: unknown;
  const decoder = new TextDecoder();
  const slicer = new Slicer(signal, ctx.sliceMs);
  const picker = (bytes: Uint8Array, from: number, to: number) => {
    try {
      current = checkRecord(decoder.decode(bytes.subarray(from, to)), limits.maxJsonDepth, limits.maxNumberDigits);
    } catch (error) {
      current = error instanceof Error ? error : new Error(String(error));
    }
  };
  try {
    await segment.scan(0, total, picker, 0, slicer, (row) => {
      const value = current;
      current = undefined;
      const record = row + 1;
      if (value instanceof Error) {
        if (value instanceof JsonSyntaxError && (value.code === 'depth' || value.code === 'number')) {
          throw new DataError(value.code === 'depth' ? 'limit-depth' : 'limit-number', value.message, { file: segment.name, row: record });
        }
        rejected.push(row);
        note('invalid-record', `not valid JSON: ${value.message}`, record);
      } else if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        rejected.push(row);
        note('not-object', 'this record is not a JSON object, so it was left out', record);
      } else {
        for (const key of Object.keys(value)) {
          if (!keys.has(key)) {
            keys.set(key, true);
            if (keys.size > limits.maxColumns) throw new DataError('limit-columns', `more than ${limits.maxColumns} different keys`, { file: segment.name, row: record });
          }
        }
      }
    });
  } catch (error) {
    rejected.discard();
    throw error;
  }
  segment.keys = [...keys.keys()];
  const bad = rejected.finish();
  segment.rejected = bad.length;
  if (bad.length > 0) {
    const accepted = new Uint32Array(total - bad.length);
    let p = 0;
    let at = 0;
    for (let row = 0; row < total; row++) {
      if (p < bad.length && bad[p] === row) p++;
      else accepted[at++] = row;
    }
    budget.reserve(accepted.byteLength, 'the list of kept records');
    budget.release(bad.byteLength);
    segment.accepted = accepted;
  } else budget.release(bad.byteLength);
}

export interface ColumnDraft {
  header: string;
  key: string;
  sources: Source[];
  /** Filled with the file's name instead of being read. */
  virtual?: 'file';
}

/** Lines the columns of several files up by header (and by repeat number), in the order first seen. */
export function unifyColumns(segments: Segment[], appendFileColumn: boolean): ColumnDraft[] {
  const drafts: Array<{ header: string; sources: Source[] }> = [];
  const lookup = new Map<string, number>();
  segments.forEach((segment, s) => {
    const seen = new Map<string, number>();
    segment.keys.forEach((name, position) => {
      const occurrence = seen.get(name) ?? 0;
      seen.set(name, occurrence + 1);
      const id = `${name}\u0000${occurrence}`;
      let at = lookup.get(id);
      if (at === undefined) {
        at = drafts.length;
        lookup.set(id, at);
        drafts.push({ header: name, sources: new Array<Source>(segments.length).fill(null) });
      }
      drafts[at]!.sources[s] = segment.kind === 'csv' ? position : name;
    });
  });
  const keys = uniqueKeys(drafts.map((d) => d.header));
  const columns: ColumnDraft[] = drafts.map((d, i) => ({ ...d, key: keys[i]! }));
  if (appendFileColumn) {
    let key = 'File';
    while (keys.includes(key)) key += ' (source)';
    columns.unshift({ header: 'File', key, sources: new Array<Source>(segments.length).fill(null), virtual: 'file' });
  }
  return columns;
}

export function summarize(segment: Segment): FileSummary {
  const records = segment.index.rows - segment.dataStart;
  return {
    name: segment.name,
    size: segment.blob.size,
    format: segment.format,
    records,
    rows: segment.rows,
    rejected: segment.rejected,
    blank: 'blank' in segment.index ? segment.index.blank : 0,
  };
}
