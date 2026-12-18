import { describe, expect, it } from 'vitest';
import { csvLine, jsonValue, rawCsvCell, safeCsvCell } from './export';

describe('spreadsheet-safe CSV', () => {
  it('quotes every cell and doubles quotes', () => {
    expect(safeCsvCell('plain')).toBe('"plain"');
    expect(safeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(safeCsvCell('')).toBe('""');
    expect(safeCsvCell('a,b\nc')).toBe('"a,b\nc"');
  });

  it('defuses anything a spreadsheet could run as a formula', () => {
    for (const bad of ['=1+1', '+1+1', '-1+1', '@SUM(A1)', '\tx', '\rx', '\nx', '＝1', '＋1', '－1', '＠x', '=HYPERLINK("http://x","y")', '-cmd|\' /C calc\'!A0']) {
      expect(safeCsvCell(bad), bad).toBe(`"'${bad.replaceAll('"', '""')}"`);
    }
  });

  it('leaves real numbers alone, signs and exponents included, but not look-alikes', () => {
    for (const ok of ['-5', '+5', '-0.5', '-.5', '1e10', '-1E-3', '12', '0']) expect(safeCsvCell(ok), ok).toBe(`"${ok}"`);
    for (const bad of ['-5-5', '-5e', '--5', '+', '-', '-1,5', '- 5', '-0x10']) expect(safeCsvCell(bad), bad).toBe(`"'${bad}"`);
  });

  it('does not touch a formula character that is not at the start', () => {
    expect(safeCsvCell('a=b')).toBe('"a=b"');
    expect(safeCsvCell('x-y')).toBe('"x-y"');
  });

  it('writes whole lines, headers included, with CRLF', () => {
    expect(csvLine(['a', '=x', 'b"c'], 'safe', ',')).toBe('"a","\'=x","b""c"\r\n');
    expect(csvLine(['a', 'b c', 'd,e', 'f"g', 'h\ni'], 'raw', ',')).toBe('a,b c,"d,e","f""g","h\ni"\r\n');
    expect(rawCsvCell('=1+1', ',')).toBe('=1+1'); // raw means raw
    expect(csvLine(['a;b', 'c'], 'raw', ';')).toBe('"a;b";c\r\n');
  });
});

describe('JSON export', () => {
  it('keeps the digits of a number by writing its own text', () => {
    expect(jsonValue('12345678901234567890.123456789', 'decimal')).toBe('12345678901234567890.123456789');
    expect(jsonValue('12.50', 'decimal')).toBe('12.50');
    expect(jsonValue('-1e5', 'number')).toBe('-1e5');
    expect(jsonValue(' 7 ', 'integer')).toBe('7');
  });

  it('writes a string for what is not a JSON number, and null for nothing', () => {
    expect(jsonValue('007', 'integer')).toBe('"007"');
    expect(jsonValue('+5', 'number')).toBe('"+5"');
    expect(jsonValue('.5', 'number')).toBe('".5"');
    expect(jsonValue('abc', 'number')).toBe('"abc"');
    expect(jsonValue('', 'number')).toBe('null');
    expect(jsonValue('', 'text')).toBe('""');
    expect(jsonValue('say "hi"\n', 'text')).toBe('"say \\"hi\\"\\n"');
    expect(jsonValue('2026-12-17', 'date')).toBe('"2026-12-17"');
  });

  it('writes booleans as booleans when they are', () => {
    expect(jsonValue('True', 'boolean')).toBe('true');
    expect(jsonValue('false', 'boolean')).toBe('false');
    expect(jsonValue('yes', 'boolean')).toBe('"yes"');
    expect(jsonValue('', 'boolean')).toBe('null');
  });
});
