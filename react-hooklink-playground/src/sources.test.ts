import type { Column } from '@koiwu/react-hooklink-data';
import { describe, expect, it } from 'vitest';
import { buildSource, sampleCsv, suggest } from './sources';

const col = (key: string, type: string, more: object = {}) => ({ key, header: key, type, ...more }) as unknown as Column;
const columns = [col('order', 'integer'), col('city', 'text'), col('amount', 'decimal', { scale: 2 }), col('date', 'date'), col('note', 'text')];

describe('the sample file', () => {
  it('has a header and the rows asked for, with several cities', () => {
    const lines = sampleCsv(30).trim().split('\n');
    expect(lines[0]).toBe('order,city,amount,quantity,date');
    expect(lines).toHaveLength(31);
    const dates = lines.slice(1).map((l) => l.split(',')[4]!);
    expect(dates).toEqual([...dates].sort()); // dates run forward, so a line over them is a line
    expect(new Set(lines.slice(1).map((l) => l.split(',')[1])).size).toBe(6);
  });
});

describe('which columns suit a chart', () => {
  it('picks a few-valued text column, a number that is not an id, and a date', () => {
    const stats = { order: { unique: 500, count: 500 }, city: { unique: 6, count: 500 }, amount: { unique: 400, count: 500 }, date: { unique: 30, count: 500 }, note: { unique: 500, count: 500 } };
    expect(suggest(columns, stats)).toEqual({ category: 'city', number: 'amount', date: 'date' });
  });
  it('suggests nothing it cannot support, and still works without summaries', () => {
    expect(suggest([col('note', 'text')], { note: { unique: 1, count: 5 } })).toEqual({});
    expect(suggest(columns, null)).toEqual({ number: 'order', date: 'date' });
  });
});

describe('the code shown to the visitor', () => {
  it('names the real columns and types, and compiles as written for odd names', () => {
    const code = buildSource(columns, { category: 'city', number: 'amount', date: 'date' });
    expect(code).toContain("columns: { order: 'integer', amount: 'decimal', date: 'date' }".replace("amount: 'decimal'", "amount: { type: 'decimal', scale: 2 }"));
    expect(code).toContain('<BarChart data={data} state={state} label={"Rows by city"} groupBy={"city"} />');
    expect(code).toContain('<LineChart');
    expect(code).toContain('<DataTable');
  });
  it('quotes keys that are not identifiers, and survives quotes in a name', () => {
    const odd = [col("it's \"odd\"", 'number'), col('plain name', 'integer')];
    const code = buildSource(odd, { number: "it's \"odd\"" });
    expect(code).toContain("'it\\'s \"odd\"': 'number'");
    expect(code).toContain("'plain name': 'integer'");
    expect(code).toContain('column={"it\'s \\"odd\\""}');
  });
  it('is still a dashboard with the table when nothing was suggested', () => {
    const code = buildSource([col('a', 'text')], null);
    expect(code).toContain('columns: {  }');
    expect(code).not.toContain('<BarChart');
    expect(code).toContain('<DataTable');
  });
});

describe('HL-93: the code keeps each column\'s whole type', () => {
  it('writes the scale of a decimal column, and a time zone', () => {
    const code = buildSource([col('price', 'decimal', { scale: 4 }), col('at', 'date', { timeZone: 'America/New_York' }), col('n', 'integer')], null);
    expect(code).toContain("price: { type: 'decimal', scale: 4 }");
    expect(code).toContain("at: { type: 'date', timeZone: 'America/New_York' }");
    expect(code).toContain("n: 'integer'");
  });
});
