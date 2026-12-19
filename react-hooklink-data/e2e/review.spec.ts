// What the independent review of 1.2 found (HL-79 to HL-96), checked in a real worker in each browser.
import { expect, test } from '@playwright/test';
import { openApp } from './helpers';

test.beforeEach(async ({ page }) => {
  await openApp(page);
});
test.afterEach(async ({ page }) => {
  await page.evaluate(() => window.harness.disposeAll()).catch(() => undefined);
});

test('HL-79: sums stay exact past 2^53, for whole numbers and decimals, grouped or not', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const file = h.makeFile('big.csv', ['g,i,d\na,2,0.02\na,9007199254740991,90071992547409.91\na,4000000000000000,1.00\n']);
    const id = h.open([file.id], { columns: { i: 'integer', d: { type: 'decimal', scale: 2 } } });
    await h.waitFor(id);
    const source = h.get(id);
    const stats = [await source.stats!('i', {}), await source.stats!('d', {})];
    const grouped = await source.aggregate!({ groupBy: 'g', measures: [{ column: 'i', fn: 'sum' }, { column: 'd', fn: 'sum' }] }, {});
    return { sums: stats.map((s) => s.sum), grouped: grouped.groups[0]!.values };
  });
  expect(result.sums).toEqual(['13007199254740993', '90071992547410.93']);
  expect(result.grouped).toEqual(['13007199254740993', '90071992547410.93']);
});

test('HL-81: two edits made at the same revision: one is refused, and undo goes back through what was applied', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const file = h.makeFile('e.csv', ['a\nx\ny\n']);
    const id = h.open([file.id]);
    const snap = await h.waitFor(id);
    const source = h.get(id);
    const settled = await Promise.allSettled([
      source.edit!.apply([{ row: 0, column: 'a', value: 'one' }], { revision: snap.revision }),
      source.edit!.apply([{ row: 0, column: 'a', value: 'two' }], { revision: snap.revision }),
    ]);
    await source.edit!.undo();
    const after = (await source.getRows({}, { offset: 0, limit: 1 })).rows[0]!.cells[0];
    return { states: settled.map((s) => s.status).sort(), after };
  });
  expect(result.states).toEqual(['fulfilled', 'rejected']);
  expect(result.after).toBe('x');
});

test('HL-90: candles in New York carry the real instants, across the day the clocks change', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const lines = ['ts,o,h,l,c'];
    for (let hour = 0; hour < 72; hour++) lines.push(`${new Date(Date.UTC(2026, 2, 7, 5) + hour * 3_600_000).toISOString()},1,2,0,1`);
    const file = h.makeFile('c.csv', [lines.join('\n') + '\n']);
    const id = h.open([file.id], { columns: { ts: 'date', o: 'number', h: 'number', l: 'number', c: 'number' } });
    await h.waitFor(id);
    const chart = await h.get(id).chart!({ kind: 'ohlc', time: 'ts', open: 'o', high: 'h', low: 'l', close: 'c', bucket: 'day', timeZone: 'America/New_York' }, {});
    if (chart.kind !== 'ohlc') throw new Error('not candles');
    return chart.candles.map((c) => [new Date(c.from).toISOString(), new Date(c.to).toISOString(), c.count]);
  });
  expect(result).toEqual([
    ['2026-03-07T05:00:00.000Z', '2026-03-08T05:00:00.000Z', 24],
    ['2026-03-08T05:00:00.000Z', '2026-03-09T04:00:00.000Z', 23], // the 8th is 23 hours long
    ['2026-03-09T04:00:00.000Z', '2026-03-10T04:00:00.000Z', 24],
    ['2026-03-10T04:00:00.000Z', '2026-03-11T04:00:00.000Z', 1],
  ]);
});

test('HL-88 and HL-96: a histogram of one value is one bin, and missing and invalid are counted inside the query', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const file = h.makeFile('h.csv', ['g,v\na,5\na,5\na,\na,x\nb,7\nb,\nb,y\nb,z\n']);
    const id = h.open([file.id], { columns: { v: 'integer' } });
    await h.waitFor(id);
    const source = h.get(id);
    const only = await source.chart!({ kind: 'histogram', column: 'v', bins: 20 }, { filters: [{ column: 'g', op: 'equals', value: 'a' }] });
    const all = await source.chart!({ kind: 'histogram', column: 'v', bins: 20 }, {});
    return [only, all].map((c) => (c.kind === 'histogram' ? { edges: c.edges, counts: c.counts, missing: c.missing, invalid: c.invalid } : null));
  });
  expect(result[0]).toEqual({ edges: [5, 6], counts: [2], missing: 1, invalid: 1 });
  expect(result[1]).toMatchObject({ missing: 2, invalid: 3 });
});

test('HL-91: an export started with a signal that is already cancelled never reads anything', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const file = h.makeFile('x.csv', ['a\n1\n2\n']);
    const id = h.open([file.id]);
    await h.waitFor(id);
    const controller = new AbortController();
    controller.abort();
    const stream = h.get(id).export!({}, { signal: controller.signal });
    try {
      await stream.getReader().read();
      return 'read';
    } catch (error) {
      return (error as Error).name;
    }
  });
  expect(result).toBe('AbortError');
});

test('HL-99: every decimal bin selects exactly the rows it counted', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const lines = ['v'];
    for (let i = 0; i <= 100; i++) lines.push((i / 100).toFixed(2));
    const file = h.makeFile('d.csv', [lines.join('\n') + '\n']);
    const id = h.open([file.id], { columns: { v: { type: 'decimal', scale: 2 } } });
    await h.waitFor(id);
    const source = h.get(id);
    const chart = await source.chart!({ kind: 'histogram', column: 'v', bins: 10 }, {});
    if (chart.kind !== 'histogram') throw new Error('not a histogram');
    const selected: number[] = [];
    for (let i = 0; i < chart.counts.length; i++) {
      const last = i === chart.counts.length - 1;
      const filters = last
        ? [{ column: 'v', op: 'between' as const, value: chart.bounds![i]!, value2: chart.bounds![i + 1]! }]
        : [{ column: 'v', op: 'gte' as const, value: chart.bounds![i]! }, { column: 'v', op: 'lt' as const, value: chart.bounds![i + 1]! }];
      selected.push((await source.getRows({ filters }, { offset: 0, limit: 1 })).total);
    }
    return { counts: chart.counts, selected, bounds: chart.bounds };
  });
  expect(result.counts).toEqual([10, 10, 10, 10, 10, 10, 10, 10, 10, 11]);
  expect(result.selected).toEqual(result.counts);
  expect(result.bounds![3]).toBe('0.30');
});

test('HL-100: in New York the 1 o\'clock hour of the night the clocks go back is two candles, each an hour long', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const lines = ['ts,o,h,l,c'];
    for (let i = 0; i < 6; i++) lines.push(`${new Date(Date.UTC(2026, 10, 1, 4) + i * 3_600_000 + 600_000).toISOString()},1,2,0,1`);
    const file = h.makeFile('f.csv', [lines.join('\n') + '\n']);
    const id = h.open([file.id], { columns: { ts: 'date', o: 'number', h: 'number', l: 'number', c: 'number' } });
    await h.waitFor(id);
    const chart = await h.get(id).chart!({ kind: 'ohlc', time: 'ts', open: 'o', high: 'h', low: 'l', close: 'c', bucket: 'hour', timeZone: 'America/New_York' }, {});
    if (chart.kind !== 'ohlc') throw new Error('not candles');
    return chart.candles.map((c) => [new Date(c.from).toISOString(), (c.to - c.from) / 3_600_000, c.count]);
  });
  expect(result).toEqual([
    ['2026-11-01T04:00:00.000Z', 1, 1],
    ['2026-11-01T05:00:00.000Z', 1, 1],
    ['2026-11-01T06:00:00.000Z', 1, 1], // the second 1 o'clock
    ['2026-11-01T07:00:00.000Z', 1, 1],
    ['2026-11-01T08:00:00.000Z', 1, 1],
    ['2026-11-01T09:00:00.000Z', 1, 1],
  ]);
});
