// One file, once it has been indexed: which records are rows, where each one is, and how to read them back.
// Only the bytes asked for are read from the file, and only the fields asked for are made into text.
import type { Slicer } from './bytes';
import { csvFields, decodeField, trimRecordEnd } from './csv-fields';
import { DataError } from './errors';
import type { Limits } from './limits';
import { parseRecord, valueText, type JsonValue } from './json-record';
import { QUOTE, type FileIndex, type Kind } from './scan';
import type { Format } from '../types';

const decoder = new TextDecoder();
const WINDOW_BYTES = 8 * 1024 * 1024;
const GAP_BYTES = 256 * 1024;

/** Fills `out[k]` with the text of the k-th wanted column of the record in `bytes[from, to)`. */
export type Picker = (bytes: Uint8Array, from: number, to: number, out: string[]) => void;
/** A CSV column position, or a JSON key, or null for a column this file does not have. */
export type Source = number | string | null;

export class Segment {
  readonly kind: Kind;
  readonly delimiter: number;
  /** The index record where data starts: 1 when a CSV has a header row, otherwise 0. */
  readonly dataStart: number;
  /** CSV: the header texts. JSON: the keys, in the order first seen. */
  keys: string[] = [];
  /** Local row to index record, when some records were left out. Null: rows follow each other. */
  accepted: Uint32Array | null = null;
  rows: number;
  rejected = 0;

  constructor(
    readonly blob: Blob,
    readonly name: string,
    readonly file: number,
    readonly format: Format,
    readonly index: FileIndex,
    header: boolean,
    private readonly limits: Limits,
  ) {
    this.kind = index.kind;
    this.delimiter = index.kind === 'csv' ? index.delimiter : 44;
    this.dataStart = index.kind === 'csv' && header ? 1 : 0;
    this.rows = Math.max(0, index.rows - this.dataStart);
  }

  /** Bytes this segment holds in the memory budget: the record positions and the list of kept records. */
  get memoryBytes(): number {
    const { index } = this;
    let bytes = index.offsets.byteLength + (this.accepted?.byteLength ?? 0);
    if (index.kind === 'json') bytes += index.lengths.byteLength;
    if (index.kind === 'csv') bytes += index.ragged.byteLength;
    return bytes;
  }

  /** The index record behind a local row. */
  idxOf(row: number): number {
    return this.accepted ? this.accepted[row]! : row + this.dataStart;
  }

  /** The record's position in the file, starting at 1. */
  recordOf(row: number): number {
    return this.idxOf(row) - this.dataStart + 1;
  }

  private start(idx: number) {
    return this.index.offsets[idx]!;
  }
  private end(idx: number) {
    const { index } = this;
    if (index.kind === 'json') return index.offsets[idx]! + index.lengths[idx]!;
    return idx + 1 < index.rows ? index.offsets[idx + 1]! : this.blob.size;
  }

  private async read(from: number, to: number): Promise<Uint8Array> {
    try {
      return new Uint8Array(await this.blob.slice(from, to).arrayBuffer());
    } catch (error) {
      throw new DataError('io', `could not read ${this.name}: ${error instanceof Error ? error.message : String(error)}`, { file: this.name });
    }
  }

  /** The bytes of a record, read alone. Used for the header and for single rows. */
  async recordBytes(idx: number): Promise<Uint8Array> {
    const bytes = await this.read(this.start(idx), this.end(idx));
    return this.kind === 'json' ? bytes : bytes.subarray(0, trimRecordEnd(bytes, 0, bytes.length));
  }

  /** A function that reads wanted columns out of a record. */
  picker(wanted: Source[]): Picker {
    if (this.kind === 'csv') return this.csvPicker(wanted as Array<number | null>);
    const keys = wanted as Array<string | null>;
    const { limits } = this;
    return (bytes, from, to, out) => {
      let record: JsonValue;
      try {
        record = parseRecord(decoder.decode(bytes.subarray(from, to)), { maxDepth: limits.maxJsonDepth, maxNumberDigits: limits.maxNumberDigits });
      } catch {
        out.fill('', 0, keys.length);
        return;
      }
      const object = record as Record<string, JsonValue>;
      for (let k = 0; k < keys.length; k++) {
        const key = keys[k];
        out[k] = key === null ? '' : valueText(object[key]);
      }
    };
  }

  private csvPicker(wanted: Array<number | null>): Picker {
    const delimiter = this.delimiter;
    const m = wanted.length;
    let last = -1;
    for (const w of wanted) if (w !== null && w > last) last = w;
    // All columns, or nearly: one full split is simpler and just as quick.
    if (last >= 0 && m >= Math.max(8, (this.keys.length * 3) / 4)) {
      return (bytes, from, to, out) => {
        const fields = csvFields(bytes, from, to, delimiter);
        for (let k = 0; k < m; k++) out[k] = wanted[k] === null ? '' : (fields[wanted[k]!] ?? '');
      };
    }
    const slots: number[][] = [];
    wanted.forEach((w, k) => {
      if (w === null) return;
      (slots[w] ??= []).push(k);
    });
    return (bytes, from, to, out) => {
      for (let k = 0; k < m; k++) out[k] = '';
      let state = 0;
      let field = 0;
      let fieldStart = from;
      for (let i = from; i <= to; i++) {
        if (i < to) {
          const c = bytes[i]!;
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
          if (c !== delimiter) {
            state = 1;
            continue;
          }
        }
        const targets = slots[field];
        if (targets) {
          const text = decodeField(bytes, fieldStart, i);
          for (const k of targets) out[k] = text;
        }
        if (field >= last) return;
        field++;
        fieldStart = i + 1;
        state = 0;
      }
    };
  }

  /**
   * Reads these rows (in the order given) and makes each into text for the wanted columns. Rows close together in
   * the file are read in one go; far apart ones in separate reads at the same time.
   */
  async readRows(rows: ArrayLike<number>, picker: Picker, width: number, signal?: AbortSignal): Promise<string[][]> {
    const n = rows.length;
    const ranges = Array.from({ length: n }, (_, k) => {
      const idx = this.idxOf(rows[k]!);
      return { k, from: this.start(idx), to: this.end(idx), idx };
    });
    const order = ranges.slice().sort((a, b) => a.from - b.from);
    const groups: Array<{ from: number; to: number; members: typeof ranges }> = [];
    for (const range of order) {
      const group = groups[groups.length - 1];
      if (group && range.from - group.to <= GAP_BYTES && range.to - group.from <= WINDOW_BYTES) {
        group.to = Math.max(group.to, range.to);
        group.members.push(range);
      } else groups.push({ from: range.from, to: range.to, members: [range] });
    }
    const result = new Array<string[]>(n);
    await Promise.all(
      groups.map(async (group) => {
        const bytes = await this.read(group.from, group.to);
        if (signal?.aborted) return;
        for (const { k, from, to } of group.members) {
          const a = from - group.from;
          let b = to - group.from;
          if (this.kind !== 'json') b = trimRecordEnd(bytes, a, b);
          const out = new Array<string>(width).fill('');
          picker(bytes, a, b, out);
          result[k] = out;
        }
      }),
    );
    return result;
  }

  /**
   * Visits rows `[rowFrom, rowTo)` in order with their wanted columns. Reads the file in windows, yields to the
   * event loop about every 12 ms, and stops when the signal says so. A row `wanted` turns down is not decoded.
   */
  async scan(rowFrom: number, rowTo: number, picker: Picker, width: number, slicer: Slicer, visit: (row: number, cells: string[]) => void, wanted?: (row: number) => boolean): Promise<void> {
    const out = new Array<string>(width).fill('');
    let row = rowFrom;
    while (row < rowTo) {
      const firstIdx = this.idxOf(row);
      const base = this.start(firstIdx);
      let next = row + 1;
      while (next < rowTo && this.end(this.idxOf(next)) - base <= WINDOW_BYTES) next++;
      const bytes = await this.read(base, this.end(this.idxOf(next - 1)));
      slicer.throwIfAborted();
      for (let r = row; r < next; r++) {
        if (!wanted || wanted(r)) {
          const idx = this.idxOf(r);
          const from = this.start(idx) - base;
          let to = this.end(idx) - base;
          if (this.kind !== 'json') to = trimRecordEnd(bytes, from, to);
          picker(bytes, from, to, out);
          visit(r, out);
        }
        if ((r & 255) === 255) await slicer.tick();
      }
      row = next;
      await slicer.tick();
    }
  }
}

