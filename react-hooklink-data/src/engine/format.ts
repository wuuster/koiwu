// What kind of file this is: from its name, then from its first bytes. An override always wins.
import { DataError } from './errors';
import type { Kind } from './scan';

export type Encoding = 'utf-8' | 'utf-16le' | 'utf-16be';

export function detectEncoding(head: Uint8Array): { encoding: Encoding; bom: number; unmarkedUtf16: boolean } {
  if (head[0] === 0xff && head[1] === 0xfe) return { encoding: 'utf-16le', bom: 2, unmarkedUtf16: false };
  if (head[0] === 0xfe && head[1] === 0xff) return { encoding: 'utf-16be', bom: 2, unmarkedUtf16: false };
  if (head[0] === 0xef && head[1] === 0xbb && head[2] === 0xbf) return { encoding: 'utf-8', bom: 3, unmarkedUtf16: false };
  // UTF-16 text without a mark has a zero byte beside most letters. Real text files have none.
  const sample = Math.min(head.length, 4096);
  let zeros = 0;
  for (let i = 0; i < sample; i++) if (head[i] === 0) zeros++;
  return { encoding: 'utf-8', bom: 0, unmarkedUtf16: sample >= 8 && zeros * 4 > sample };
}

const EXTENSIONS: Record<string, 'csv' | 'tsv' | 'ndjson' | 'json'> = {
  csv: 'csv',
  tsv: 'tsv',
  tab: 'tsv',
  txt: 'csv',
  ndjson: 'ndjson',
  jsonl: 'ndjson',
  json: 'json',
};

const firstByte = (head: Uint8Array) => {
  for (let i = 0; i < head.length; i++) {
    const c = head[i]!;
    if (c !== 32 && c !== 9 && c !== 10 && c !== 13) return c;
  }
  return -1;
};

/** `csv`, `tsv`, `ndjson` or `json` from the name and the start of the file. */
export function detectFormat(name: string, head: Uint8Array): 'csv' | 'tsv' | 'ndjson' | 'json' {
  const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase() ?? '';
  const byName = EXTENSIONS[extension];
  const first = firstByte(head);
  if (byName === 'json' || byName === 'ndjson') {
    if (first === 0x5b) return 'json'; // [
    if (first === 0x7b) return 'ndjson'; // {
    return byName;
  }
  if (byName) return byName;
  if (first === 0x5b) return 'json';
  if (first === 0x7b) return 'ndjson';
  return 'csv';
}

export const kindOf = (format: 'csv' | 'tsv' | 'ndjson' | 'json'): Kind => (format === 'tsv' ? 'csv' : format);

const CANDIDATES = [',', '\t', ';', '|'];

/** Picks the delimiter that splits the first lines into the same number of fields, outside quotes. */
export function sniffDelimiter(head: Uint8Array, preferred?: string): string {
  if (preferred) return preferred;
  const text = new TextDecoder().decode(head.subarray(0, 65536));
  const counts = CANDIDATES.map(() => [] as number[]);
  const current = CANDIDATES.map(() => 0);
  let quoted = false;
  let lines = 0;
  for (let i = 0; i < text.length && lines < 30; i++) {
    const c = text[i]!;
    if (c === '"') quoted = !quoted;
    else if (!quoted && c === '\n') {
      if (i > 0 && text[i - 1] !== '\n') {
        current.forEach((n, k) => counts[k]!.push(n));
        lines++;
      }
      current.fill(0);
    } else if (!quoted) {
      const k = CANDIDATES.indexOf(c);
      if (k >= 0) current[k]!++;
    }
  }
  let best = ',';
  let bestScore = 0;
  CANDIDATES.forEach((candidate, k) => {
    const list = counts[k]!;
    const first = list[0] ?? 0;
    if (first === 0) return;
    const score = list.filter((n) => n === first).length * 1000 + first;
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  });
  return best;
}

/** Whole-file transcode of UTF-16 to UTF-8, up to a size. Larger files are refused with a clear message. */
export async function transcodeUtf16(blob: Blob, encoding: 'utf-16le' | 'utf-16be', bom: number, maxBytes: number, file?: string): Promise<Blob> {
  if (blob.size > maxBytes) {
    throw new DataError('encoding', `this file is UTF-16 and larger than ${Math.round(maxBytes / (1024 * 1024))} MB; save it as UTF-8 to open it`, { file });
  }
  const text = new TextDecoder(encoding).decode(await blob.slice(bom).arrayBuffer());
  return new Blob([new TextEncoder().encode(text)]);
}
