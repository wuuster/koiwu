// Helpers for tests: a seeded random generator, an independent CSV writer (so the right answer is known by
// construction), and ways to cut bytes into chunks.
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Random = () => number;
export const pick = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
const encoder = new TextEncoder();
export const bytesOf = (text: string) => encoder.encode(text);

const PIECES = ['a', 'b', ' ', 'x y', 'é', '日本', 'Zoë', ',', '"', '\n', '\r\n', '1234', '=1+1', '-5', ';', '\t', "5'10"];
export function randomField(random: Random) {
  let text = '';
  for (let n = Math.floor(random() * 4); n > 0; n--) text += pick(random, PIECES);
  return text;
}

export interface WrittenCsv {
  text: string;
  records: string[][];
  starts: number[];
}

/** Writes a CSV file and says what is in it and where every record starts. */
export function writeCsv(
  random: Random,
  { delimiter, newline, fieldCount, recordCount, finalNewline }: { delimiter: string; newline: string; fieldCount: number; recordCount: number; finalNewline: boolean },
): WrittenCsv {
  const records: string[][] = [];
  const starts: number[] = [];
  let text = '';
  let offset = 0;
  for (let r = 0; r < recordCount; r++) {
    const fields = Array.from({ length: fieldCount }, () => randomField(random));
    records.push(fields);
    starts.push(offset);
    const quoted = fields.map((f) => (/[",\n\r]/.test(f) || f.includes(delimiter) ? `"${f.replaceAll('"', '""')}"` : f));
    const line = quoted.join(delimiter) + (r < recordCount - 1 || finalNewline ? newline : '');
    text += line;
    offset += bytesOf(line).length;
  }
  return { text, records, starts };
}

export function chunked(bytes: Uint8Array, random: Random, maxChunk: number): Uint8Array[] {
  const parts: Uint8Array[] = [];
  for (let i = 0; i < bytes.length; ) {
    const n = 1 + Math.floor(random() * maxChunk);
    parts.push(bytes.subarray(i, i + n));
    i += n;
  }
  return parts;
}

export function runIndexer<R>(indexer: { push(chunk: Uint8Array, base: number): void; finish(): R }, parts: Uint8Array[]): R {
  let base = 0;
  for (const part of parts) {
    indexer.push(part, base);
    base += part.length;
  }
  return indexer.finish();
}

export function randomJson(random: Random, depth = 0): unknown {
  const kind = Math.floor(random() * (depth > 2 ? 4 : 7));
  if (kind === 0) return Math.floor(random() * 1000) / (random() < 0.5 ? 1 : 100);
  if (kind === 1) return pick(random, ['plain', 'has "quotes"', 'brace } and ] bracket [ {', 'back\\slash', 'new\nline', 'é日本😀', '']);
  if (kind === 2) return pick(random, [true, false, null]);
  if (kind === 3) return -Math.floor(random() * 50);
  if (kind === 4) return Array.from({ length: Math.floor(random() * 4) }, () => randomJson(random, depth + 1));
  const object: Record<string, unknown> = {};
  for (let n = Math.floor(random() * 4); n > 0; n--) object[pick(random, ['a', 'b', 'k"ey', 'x y', 'é', '__proto__ ', 'z'])] = randomJson(random, depth + 1);
  return object;
}
export const randomRecord = (random: Random) => ({
  id: Math.floor(random() * 1e6),
  name: pick(random, ['Ann', 'Bo "B" Lee', 'curly } bracket', 'x']),
  tags: randomJson(random, 1),
  nested: randomJson(random),
});
