import { NL, CR, QUOTE } from './scan';

const decoder = new TextDecoder();

/** Splits one CSV record's text into its fields. Handles quoted fields, doubled quotes and line breaks inside quotes. */
export function splitCsvRecord(text: string, delimiter = ','): string[] {
  const fields: string[] = [];
  let field = '';
  let state = 0; // 0 field start, 1 plain, 2 in quotes, 3 after a closing quote
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (state === 2) {
      if (ch === '"') state = 3;
      else field += ch;
    } else if (state === 3 && ch === '"') {
      field += '"';
      state = 2;
    } else if (state === 0 && ch === '"') {
      state = 2;
    } else if (ch === delimiter) {
      fields.push(field);
      field = '';
      state = 0;
    } else {
      field += ch;
      state = 1;
    }
  }
  fields.push(field);
  return fields;
}

/** Removes the line break that ends a record. */
export function trimRecordEnd(bytes: Uint8Array, from: number, to: number): number {
  while (to > from && (bytes[to - 1] === NL || bytes[to - 1] === CR)) to--;
  return to;
}

function asciiField(bytes: Uint8Array, from: number, to: number): string | null {
  if (to - from > 128) return null;
  for (let i = from; i < to; i++) if (bytes[i]! > 127 || bytes[i] === QUOTE) return null;
  return String.fromCharCode.apply(null, bytes.subarray(from, to) as unknown as number[]);
}

/** Makes the text of one field. Short ASCII text is built directly: much faster than the decoder in Chromium. */
export function decodeField(bytes: Uint8Array, from: number, to: number): string {
  const text = asciiField(bytes, from, to);
  if (text !== null) return text;
  if (to - from >= 2 && bytes[from] === QUOTE && bytes[to - 1] === QUOTE) {
    return decoder.decode(bytes.subarray(from + 1, to - 1)).replaceAll('""', '"');
  }
  return decoder.decode(bytes.subarray(from, to));
}

/** One field of a record, by position, without decoding the rest. `null` when the record is shorter. */
export function csvFieldAt(bytes: Uint8Array, from: number, to: number, wanted: number, delimiter: number): string | null {
  let state = 0;
  let index = 0;
  let fieldStart = from;
  for (let i = from; i < to; i++) {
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
    if (c === delimiter) {
      if (index === wanted) return decodeField(bytes, fieldStart, i);
      index++;
      fieldStart = i + 1;
      state = 0;
    } else {
      state = 1;
    }
  }
  return index === wanted ? decodeField(bytes, fieldStart, to) : null;
}

/** Every field of a record, as text. */
export function csvFields(bytes: Uint8Array, from: number, to: number, delimiter: number): string[] {
  return splitCsvRecord(decoder.decode(bytes.subarray(from, to)), String.fromCharCode(delimiter));
}
