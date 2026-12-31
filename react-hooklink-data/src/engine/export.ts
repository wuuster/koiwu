// Writing rows out as CSV or JSON. The default is made for opening in a spreadsheet, where a cell that starts
// with = + - @ can be run as a formula, so those are defused. `raw` writes the values exactly as they are.
const STRICT_NUMBER = /^[+-]?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)(?:[eE][+-]?[0-9]+)?$/;
// = + - @ tab, carriage return, line feed, and the full-width forms of = + - @
const FORMULA_START = /^[=+\-@\t\r\n\uFF1D\uFF0B\uFF0D\uFF20]/;
const JSON_NUMBER = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?$/;

/** In quotes, with quotes doubled. Most cells hold none, and looking first makes writing the lines twice as fast. */
const quoted = (text: string) => `"${text.includes('"') ? text.replaceAll('"', '""') : text}"`;

/** A cell for a spreadsheet: quoted, quotes doubled, and a leading `'` when it could run as a formula. */
export function safeCsvCell(text: string): string {
  const defused = FORMULA_START.test(text) && !STRICT_NUMBER.test(text) ? `'${text}` : text;
  return quoted(defused);
}

export function rawCsvCell(text: string, delimiter: string): string {
  return text.includes('"') || text.includes(delimiter) || text.includes('\n') || text.includes('\r') ? quoted(text) : text;
}

export function csvLine(cells: string[], mode: 'safe' | 'raw', delimiter: string): string {
  const make = mode === 'safe' ? safeCsvCell : (c: string) => rawCsvCell(c, delimiter);
  return cells.map(make).join(delimiter) + '\r\n';
}

/** A JSON value for a cell: its own text when that is a valid JSON number, so no digit is lost. */
export function jsonValue(text: string, type: 'text' | 'number' | 'integer' | 'decimal' | 'boolean' | 'date'): string {
  if (type === 'text' || type === 'date') return JSON.stringify(text);
  const trimmed = text.trim();
  if (trimmed === '') return 'null';
  if (type === 'boolean') {
    const lower = trimmed.toLowerCase();
    return lower === 'true' ? 'true' : lower === 'false' ? 'false' : JSON.stringify(text);
  }
  return JSON_NUMBER.test(trimmed) ? trimmed : JSON.stringify(text);
}
