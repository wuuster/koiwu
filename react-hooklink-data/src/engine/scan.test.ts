import Papa from 'papaparse';
import { describe, expect, it } from 'vitest';
import { MemoryBudget } from './budget';
import { csvFields, splitCsvRecord, trimRecordEnd } from './csv-fields';
import { DataError, MemoryBudgetError } from './errors';
import { JsonSyntaxError, Num, parseRecord, valueText, type JsonValue } from './json-record';
import { CsvIndexer, JsonArrayIndexer, LineIndexer, indexBlob, type CsvIndex } from './scan';
import { bytesOf, chunked, pick, randomRecord, rng, runIndexer, writeCsv } from '../test-support/random';

const csvIndex = (text: string, delimiter = 44) => {
  const bytes = bytesOf(text);
  return runIndexer(new CsvIndexer(bytes.length, delimiter, { limits: { maxRecordBytes: 16e6, maxColumns: 16384, maxJsonDepth: 64, maxNumberDigits: 1000, maxStoredIssues: 10000, notCsvSample: 10000 }, startOffset: 0 }), [bytes]);
};

/** The fields of every record, read the way the engine reads a page. */
function recordsOf(text: string, index: CsvIndex): string[][] {
  const bytes = bytesOf(text);
  return Array.from(index.offsets, (from, r) => {
    const end = r + 1 < index.rows ? index.offsets[r + 1]! : bytes.length;
    return csvFields(bytes, from, trimRecordEnd(bytes, from, end), index.delimiter);
  });
}

describe('CSV records', () => {
  it('start in the same places for any chunk size (400 random files)', () => {
    const random = rng(1);
    for (let n = 0; n < 400; n++) {
      const delimiter = pick(random, [',', ';', '\t']);
      const doc = writeCsv(random, { delimiter, newline: pick(random, ['\n', '\r\n']), fieldCount: 2 + Math.floor(random() * 4), recordCount: 1 + Math.floor(random() * 12), finalNewline: random() < 0.5 });
      const bytes = bytesOf(doc.text);
      const result = runIndexer(
        new CsvIndexer(bytes.length, delimiter.charCodeAt(0), { limits: { maxRecordBytes: 16e6, maxColumns: 16384, maxJsonDepth: 64, maxNumberDigits: 1000, maxStoredIssues: 10000, notCsvSample: 10000 }, startOffset: 0 }),
        chunked(bytes, random, pick(random, [1, 2, 3, 7, 64])),
      );
      expect(Array.from(result.offsets), `file ${n}`).toEqual(doc.starts);
      expect(result.raggedCount).toBe(0);
      expect(result.unclosedQuoteRecord).toBe(-1);
    }
  });

  it('have the fields the writer wrote, and the same fields as Papa Parse (400 random files)', () => {
    const random = rng(2);
    for (let n = 0; n < 400; n++) {
      const delimiter = pick(random, [',', ';', '\t']);
      const newline = pick(random, ['\n', '\r\n']);
      const doc = writeCsv(random, { delimiter, newline, fieldCount: 2 + Math.floor(random() * 4), recordCount: 1 + Math.floor(random() * 10), finalNewline: random() < 0.5 });
      const index = csvIndex(doc.text, delimiter.charCodeAt(0));
      expect(recordsOf(doc.text, index), `ours, file ${n}`).toEqual(doc.records);
      const papa = Papa.parse(doc.text, { delimiter, newline, skipEmptyLines: false }).data;
      if (papa.length === doc.records.length + 1 && papa.at(-1)!.length === 1 && papa.at(-1)![0] === '') papa.pop();
      expect(papa, `papaparse, file ${n}`).toEqual(doc.records);
    }
  });

  it('count malformed records instead of skipping them', () => {
    expect(csvIndex('a,b,c\n1,2\n3,4,5\n6,7,8,9\n').raggedCount).toBe(2);
    expect(Array.from(csvIndex('a,b,c\n1,2\n3,4,5\n6,7,8,9\n').ragged)).toEqual([1, 3]);
    expect(csvIndex('a,b\n1,"never closed\n2,3\n').unclosedQuoteRecord).toBe(1);
    // a quote in the middle of a plain field is just a character
    const text = 'name,height\nJo,5\'10" tall\nAl,6\'1"\n';
    const index = csvIndex(text);
    expect(index.rows).toBe(3);
    expect(recordsOf(text, index)).toEqual([['name', 'height'], ['Jo', '5\'10" tall'], ['Al', '6\'1"']]);
  });

  it('skip empty lines, in any style, and say how many', () => {
    const index = csvIndex('a,b\n\n1,2\r\n\r\n3,4\n\n');
    expect(index.rows).toBe(3);
    expect(index.blank).toBe(3);
    expect(index.raggedCount).toBe(0);
    expect(recordsOf('a,b\n\n1,2\r\n\r\n3,4\n\n', index)).toEqual([['a', 'b'], ['1', '2'], ['3', '4']]);
    expect(csvIndex('\r\n').rows).toBe(0);
    expect(csvIndex('').rows).toBe(0);
    expect(csvIndex('\n\na,b\n').rows).toBe(1);
    // a line break inside quotes is part of the field, not an empty line
    expect(csvIndex('a\n"x\n\ny"\n').rows).toBe(2);
    // a lone carriage return at the end is an empty line, not a record
    expect(csvIndex('a,b\n1,2\n\r').rows).toBe(2);
  });

  it('keep a last record that has no line break, and one made only of a quoted empty value', () => {
    expect(csvIndex('a,b\n1,2').rows).toBe(2);
    expect(csvIndex('a\n""\n').rows).toBe(2);
  });

  it('skip a byte order mark', async () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...bytesOf('a,b\n1,2\n')]);
    const index = await indexBlob(new Blob([bytes]), 'csv');
    expect(Array.from(index.offsets)).toEqual([3, 7]);
  });

  it('stop with "this does not look like CSV" when most records have the wrong number of fields', async () => {
    const lines = ['a,b,c', ...Array.from({ length: 30 }, (_, i) => (i % 5 === 0 ? '1,2,3' : 'just one field'))];
    await expect(indexBlob(new Blob([lines.join('\n')]), 'csv')).rejects.toMatchObject({ code: 'not-csv' });
    // exactly half is allowed, and a file with only a few odd records is not refused
    const half = ['a,b', '1,2', '3', '4,5', '6'].join('\n');
    await expect(indexBlob(new Blob([half]), 'csv')).resolves.toMatchObject({ raggedCount: 2 });
    // the rule looks at the first records only, and applies once there are enough of them
    const big = ['a,b', ...Array.from({ length: 30 }, () => '1,2'), ...Array.from({ length: 50 }, () => 'x')].join('\n');
    await expect(indexBlob(new Blob([big]), 'csv', { limits: { notCsvSample: 20 } })).resolves.toMatchObject({ raggedCount: 50 });
    const early = ['a,b', ...Array.from({ length: 30 }, () => 'x')].join('\n');
    await expect(indexBlob(new Blob([early]), 'csv', { limits: { notCsvSample: 20 } })).rejects.toMatchObject({ code: 'not-csv' });
  });

  it('remember every malformed record, however many there are, and give back the memory when abandoned', async () => {
    const text = ['a,b', ...Array.from({ length: 4000 }, (_, i) => (i % 3 === 0 ? 'x' : '1,2'))].join('\n');
    const index = (await indexBlob(new Blob([text]), 'csv')) as CsvIndex;
    expect(index.raggedCount).toBe(1334);
    expect(index.ragged.length).toBe(1334);
    expect(index.ragged[0]).toBe(1);
    expect(index.ragged[1333]).toBe(4000); // the line at i = 3999 is record 4000
    const budget = new MemoryBudget(1024 * 1024);
    await expect(indexBlob(new Blob([text + '\n"never closed']), 'csv', { budget, signal: AbortSignal.abort() })).rejects.toMatchObject({ code: 'aborted' });
    expect(budget.accounted).toBe(0);
  });
});

describe('NDJSON records', () => {
  it('start in the same places for any chunk size, and blank lines are counted (300 files)', () => {
    const random = rng(3);
    const limits = { maxRecordBytes: 16e6, maxColumns: 16384, maxJsonDepth: 64, maxNumberDigits: 1000, maxStoredIssues: 10000, notCsvSample: 10000 };
    for (let n = 0; n < 300; n++) {
      const newline = pick(random, ['\n', '\r\n']);
      let text = '';
      const starts: number[] = [];
      let blank = 0;
      for (let r = 0, count = 1 + Math.floor(random() * 10); r < count; r++) {
        if (random() < 0.2) {
          text += newline;
          blank++;
        }
        starts.push(bytesOf(text).length);
        text += JSON.stringify(randomRecord(random)) + (r < count - 1 || random() < 0.5 ? newline : '');
      }
      const bytes = bytesOf(text);
      const result = runIndexer(new LineIndexer(bytes.length, { limits, startOffset: 0 }), chunked(bytes, random, pick(random, [1, 5, 64])));
      expect(Array.from(result.offsets), `file ${n}`).toEqual(starts);
      expect(result.blank, `blank lines, file ${n}`).toBe(blank);
    }
  });

  it('treat a lone carriage return at the end as an empty line', async () => {
    const index = await indexBlob(new Blob(['{"a":1}\n\r']), 'ndjson');
    expect(index).toMatchObject({ rows: 1, blank: 1 });
  });
});

describe('JSON array records', () => {
  it('give each element’s start and length for any chunk size (300 files)', () => {
    const random = rng(4);
    const limits = { maxRecordBytes: 16e6, maxColumns: 16384, maxJsonDepth: 64, maxNumberDigits: 1000, maxStoredIssues: 10000, notCsvSample: 10000 };
    for (let n = 0; n < 300; n++) {
      const count = Math.floor(random() * 10);
      let text = pick(random, ['[', '  [\n', '[ ']);
      const starts: number[] = [];
      const lengths: number[] = [];
      for (let r = 0; r < count; r++) {
        const element = JSON.stringify(randomRecord(random));
        starts.push(bytesOf(text).length);
        lengths.push(bytesOf(element).length);
        text += element + (r < count - 1 ? pick(random, [',', ',\n', ' , ', ',\r\n  ']) : '');
      }
      text += pick(random, [']', '\n]\n', ' ]']);
      const bytes = bytesOf(text);
      const result = runIndexer(new JsonArrayIndexer(bytes.length, { limits, startOffset: 0 }), chunked(bytes, random, pick(random, [1, 3, 64])));
      expect(Array.from(result.offsets), `starts ${n}`).toEqual(starts);
      expect(Array.from(result.lengths), `lengths ${n}`).toEqual(lengths);
      expect(result.truncated).toBe(false);
      expect((JSON.parse(text) as unknown[]).length).toBe(count);
    }
  });

  it('notice a file that ends early, has loose values, or has data after the end', async () => {
    expect(await indexBlob(new Blob(['[{"a":1},{"a":2']), 'json')).toMatchObject({ truncated: true, rows: 1 });
    expect(await indexBlob(new Blob(['[{"a":1}, 5, "x"]']), 'json')).toMatchObject({ sawPrimitive: true, rows: 1 });
    expect(await indexBlob(new Blob(['[{"a":1}] [{"a":2}]']), 'json')).toMatchObject({ trailingData: true });
  });
});

describe('the JSON record reader', () => {
  it('matches JSON.parse, and keeps the text of numbers (500 random records)', () => {
    const random = rng(5);
    const plain = (value: unknown): unknown => {
      if (value instanceof Num) return Number(value.text);
      if (Array.isArray(value)) return value.map(plain);
      if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).map((k) => [k, plain((value as Record<string, unknown>)[k])]));
      return value;
    };
    for (let n = 0; n < 500; n++) {
      const text = JSON.stringify(randomRecord(random));
      expect(plain(parseRecord(text)), text).toEqual(JSON.parse(text));
    }
  });

  it('does not round big numbers, and does not let a key reach the prototype', () => {
    const hard = parseRecord('{"balance":12345678901234567890.123456789,"big":1e400,"id":9007199254740993,"neg":-0.50}') as Record<string, Num>;
    expect(hard.balance!.text).toBe('12345678901234567890.123456789');
    expect(hard.id!.text).toBe('9007199254740993');
    expect((JSON.parse('{"id":9007199254740993}') as { id: number }).id).toBe(9007199254740992); // JSON.parse rounds it
    const poisoned = parseRecord('{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":2}}}') as Record<string, Record<string, Num>>;
    expect(Object.getPrototypeOf(poisoned)).toBeNull();
    expect(poisoned['__proto__']!['polluted']!.text).toBe('1');
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('refuses what is not JSON, numbers with too many digits, and nesting that is too deep', () => {
    expect(() => parseRecord('{"a":1} x')).toThrow(JsonSyntaxError);
    expect(() => parseRecord('{"a":01}')).toThrow(SyntaxError);
    expect(() => parseRecord('{"a":}')).toThrow(SyntaxError);
    expect(() => parseRecord('{"a" 1}')).toThrow('colon expected');
    expect(() => parseRecord('{a:1}')).toThrow('key expected');
    expect(() => parseRecord('[1 2]')).toThrow('comma or bracket expected');
    expect(() => parseRecord('{"a":1 "b":2}')).toThrow('comma or brace expected');
    expect(() => parseRecord('"abc')).toThrow('unterminated string');
    expect(() => parseRecord('')).toThrow('unexpected end');
    expect(() => parseRecord('nope')).toThrow('unexpected character');
    expect(() => parseRecord('['.repeat(100) + ']'.repeat(100))).toThrow(expect.objectContaining({ code: 'depth' }));
    expect(() => parseRecord('{"a":' + '1'.repeat(1001) + '}')).toThrow(expect.objectContaining({ code: 'number' }));
    expect(parseRecord('{"a":' + '1'.repeat(1000) + '}')).toBeTruthy();
    expect(() => parseRecord('{"a":' + '1'.repeat(11) + '}', { maxNumberDigits: 10 })).toThrow(expect.objectContaining({ code: 'number' }));
    expect(() => parseRecord('[[1]]', { maxDepth: 1 })).toThrow(expect.objectContaining({ code: 'depth' }));
  });

  it('reads empty objects and arrays, true, false, null, escapes and exponents', () => {
    expect(valueText(parseRecord('{}'))).toBe('{}');
    expect(valueText(parseRecord('[]'))).toBe('[]');
    expect(valueText(parseRecord('{"a":[1,{"b":null},"x\\n"],"c":true,"d":false,"e":1.5e-3}'))).toBe('{"a":[1,{"b":null},"x\\n"],"c":true,"d":false,"e":1.5e-3}');
    expect(parseRecord('"\\u00e9\\n"')).toBe('é\n');
  });

  it('shows a cell as text: strings and numbers as written, null and missing as empty', () => {
    expect(valueText('abc')).toBe('abc');
    expect(valueText(new Num('1.50'))).toBe('1.50');
    expect(valueText(null)).toBe('');
    expect(valueText(undefined)).toBe('');
    expect(valueText(true)).toBe('true');
    expect(valueText(false)).toBe('false');
    expect(valueText([new Num('1'), 'x', null, false] as JsonValue)).toBe('[1,"x",null,false]');
  });
});

describe('limits', () => {
  it('refuse a long record, too many columns, deep JSON and a wrong format', async () => {
    const fails = (promise: Promise<unknown>, code: string) => expect(promise).rejects.toSatisfy((e) => e instanceof DataError && e.code === code);
    await fails(indexBlob(new Blob(['a,b\n', 'x'.repeat(2_000_000), '\n']), 'csv', { limits: { maxRecordBytes: 1_000_000 } }), 'limit-record');
    await fails(indexBlob(new Blob(['a,'.repeat(20000), '\n']), 'csv'), 'limit-columns');
    // the boundary: 16,384 columns is allowed, 16,385 is not
    expect((await indexBlob(new Blob([Array(16384).fill('a').join(',') + '\n']), 'csv')).rows).toBe(1);
    await fails(indexBlob(new Blob([Array(16385).fill('a').join(',') + '\n']), 'csv'), 'limit-columns');
    expect((await indexBlob(new Blob(['a,b\n1,2\n']), 'csv', { limits: { maxColumns: 2 } })).rows).toBe(2);
    await fails(indexBlob(new Blob(['a,b,c\n']), 'csv', { limits: { maxColumns: 2 } }), 'limit-columns');
    await fails(indexBlob(new Blob(['[' + '{"a":'.repeat(100) + '1' + '}'.repeat(100) + ']']), 'json'), 'limit-depth');
    await fails(indexBlob(new Blob(['{"a":1}']), 'json'), 'format');
    await fails(indexBlob(new Blob(['']), 'json'), 'format');
    await fails(indexBlob(new Blob(['x'.repeat(2_000_000)]), 'ndjson', { limits: { maxRecordBytes: 1_000_000 } }), 'limit-record');
    await fails(indexBlob(new Blob(['[{"a":"' + 'x'.repeat(2_000_000) + '"}]']), 'json', { limits: { maxRecordBytes: 1_000_000 } }), 'limit-record');
  });

  it('say which file and record a problem is in', async () => {
    const error = await indexBlob(new Blob(['a,b\n1,2\n', 'x'.repeat(200), '\n']), 'csv', { limits: { maxRecordBytes: 100 }, file: 'big.csv' }).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: 'limit-record', file: 'big.csv', row: 2 });
  });
});

describe('memory and cancelling', () => {
  it('refuses before allocating when the row positions would not fit the budget', async () => {
    const rows = Array.from({ length: 50_000 }, (_, i) => `${i},x`).join('\n');
    const budget = new MemoryBudget(64 * 1024); // room for the first list only
    await expect(indexBlob(new Blob([rows]), 'csv', { budget })).rejects.toBeInstanceOf(MemoryBudgetError);
    expect(budget.accounted).toBe(0); // everything reserved was given back
    const roomy = new MemoryBudget(64 * 1024 * 1024);
    const index = await indexBlob(new Blob([rows]), 'csv', { budget: roomy });
    expect(index.rows).toBe(50_000);
    expect(roomy.accounted).toBe(index.offsets.byteLength); // exactly what the index holds
  });

  it('stops when told to, and gives back what it had reserved', async () => {
    const rows = Array.from({ length: 200_000 }, (_, i) => `${i},xxxxxxxxxxxx`).join('\n');
    const controller = new AbortController();
    const budget = new MemoryBudget(64 * 1024 * 1024);
    controller.abort();
    await expect(indexBlob(new Blob([rows]), 'csv', { signal: controller.signal, budget })).rejects.toMatchObject({ name: 'AbortError', code: 'aborted' });
    expect(budget.accounted).toBe(0);
  });

  it('reports progress, ending at 1', async () => {
    const seen: number[] = [];
    await indexBlob(new Blob(['a,b\n1,2\n']), 'csv', { onProgress: (f) => seen.push(f) });
    expect(seen.at(-1)).toBe(1);
    await indexBlob(new Blob(['']), 'ndjson', { onProgress: (f) => seen.push(f) });
    expect(seen.at(-1)).toBe(1);
  });
});

describe('splitCsvRecord', () => {
  it('keeps an empty trailing field and handles quotes, doubled quotes and other delimiters', () => {
    expect(splitCsvRecord('a,b,')).toEqual(['a', 'b', '']);
    expect(splitCsvRecord('"a,b","c""d",e')).toEqual(['a,b', 'c"d', 'e']);
    expect(splitCsvRecord('a;b', ';')).toEqual(['a', 'b']);
    expect(splitCsvRecord('')).toEqual(['']);
  });
});
