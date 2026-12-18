// Files that are broken, hostile or just not what they say, opened by the real worker in each browser. None may hang,
// crash the page or use memory beyond the limits; each must say in plain words what is wrong.
import { expect, test, type Page } from '@playwright/test';
import { openApp } from './helpers';

test.beforeEach(async ({ page }) => {
  await openApp(page);
});
test.afterEach(async ({ page }) => {
  await page.evaluate(() => window.harness.disposeAll()).catch(() => undefined);
});

/** Opens a file made of these parts and reports how it went. */
async function openText(page: Page, name: string, parts: Array<string | number[]>, options: Record<string, unknown> = {}) {
  return page.evaluate(
    async ([name, parts, options]) => {
      const h = window.harness;
      const file = h.makeFile(name as string, parts as Array<string | number[]>);
      const id = h.open([file.id], options as Parameters<typeof h.open>[1]);
      const s = await h.waitFor(id);
      const rows = s.status === 'ready' ? (await h.get(id).getRows({}, { offset: 0, limit: 10 })).rows.map((r) => r.cells) : null;
      return { status: s.status, error: s.error, file: s.files[0], incomplete: s.incomplete, counts: s.issues.counts, messages: s.issues.items.map((i) => i.message), rows, live: h.workers.live() };
    },
    [name, parts, options] as const,
  );
}

test('random bytes named .csv are refused as not CSV', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const file = h.makeNoise('photo.csv', 3_000_000);
    const id = h.open([file.id]);
    const s = await h.waitFor(id);
    return { status: s.status, error: s.error, rows: s.rowCount };
  });
  expect(result.status).toBe('error');
  expect(result.error).toMatchObject({ code: 'not-csv', file: 'photo.csv' });
  expect(result.error?.message).toMatch(/does not look like CSV/);
  expect(result.rows).toBe(0);
});

test('a .json file that is one object says how to read one record per line', async ({ page }) => {
  const result = await openText(page, 'one.json', ['{"a":1}']);
  expect(result.status).toBe('error');
  expect(result.error).toMatchObject({ code: 'format' });
  expect(result.error?.message).toMatch(/not a JSON array.*\.ndjson/);
});

test('an unclosed quote leaves that record out, keeps the rest, and says so', async ({ page }) => {
  const result = await openText(page, 'q.csv', ['a,b\n1,2\n3,"4\n5,6\n']);
  expect(result.status).toBe('ready');
  expect(result.rows).toEqual([['1', '2']]);
  expect(result.incomplete).toBe(true);
  expect(result.counts).toEqual({ 'unclosed-quote': 1 });
  expect(result.file).toMatchObject({ records: 2, rows: 1, rejected: 1 });
});

test('records with too many or too few fields are left out and counted', async ({ page }) => {
  const result = await openText(page, 'r.csv', ['a,b\n1,2\n3\n4,5,6\n7,8\n']);
  expect(result.status).toBe('ready');
  expect(result.rows).toEqual([['1', '2'], ['7', '8']]);
  expect(result.incomplete).toBe(true);
  expect(result.counts).toEqual({ ragged: 2 });
  expect(result.file).toMatchObject({ records: 4, rows: 2, rejected: 2 });
});

test('a record longer than the limit stops the open, with the record named', async ({ page }) => {
  const result = await openText(page, 'long.csv', ['a,b\n1,2\n', 'x'.repeat(17_000_000)]);
  expect(result.status).toBe('error');
  expect(result.error).toMatchObject({ code: 'limit-record', file: 'long.csv' });
  expect(result.error?.message).toMatch(/16777216/);
});

test('the limits can be lowered: columns, record size, JSON depth and number length', async ({ page }) => {
  const columns = await openText(page, 'c.csv', ['a,b,c,d\n1,2,3,4\n'], { limits: { maxColumns: 3 } });
  expect(columns.error).toMatchObject({ code: 'limit-columns' });
  const record = await openText(page, 'r.csv', ['a,b\n1,2\n3,' + 'y'.repeat(5000) + '\n'], { limits: { maxRecordBytes: 1000 } });
  expect(record.error).toMatchObject({ code: 'limit-record' });
  const deep = await openText(page, 'deep.json', ['['.repeat(100) + ']'.repeat(100)]);
  expect(deep.error).toMatchObject({ code: 'limit-depth' });
  const number = await openText(page, 'big.ndjson', ['{"a":' + '1'.repeat(2000) + '}\n{"a":2}\n']);
  expect(number.error).toMatchObject({ code: 'limit-number' });
});

test('an empty file is an error, and a file with only a header is an empty table', async ({ page }) => {
  const empty = await openText(page, 'empty.csv', ['']);
  expect(empty.error).toMatchObject({ code: 'format' });
  expect(empty.error?.message).toMatch(/no records/);
  const header = await openText(page, 'head.csv', ['a,b\n']);
  expect(header.status).toBe('ready');
  expect(header.rows).toEqual([]);
});

test('bytes that are not UTF-8 become replacement characters instead of failing', async ({ page }) => {
  const result = await openText(page, 'bad.csv', ['a,b\n', [0x61, 0xff, 0xfe, 0x2c, 0x62, 0x0a]]);
  expect(result.status).toBe('ready');
  expect(result.rows).toEqual([['a\ufffd\ufffd', 'b']]);
});

test('numbers and text that look like formulas or code are data, never run', async ({ page }) => {
  const result = await openText(page, 'x.csv', ['name,v\n"=cmd|\' /C calc\'!A0",<script>alert(1)</script>\n"__proto__",constructor\n']);
  expect(result.rows).toEqual([['=cmd|\' /C calc\'!A0', '<script>alert(1)</script>'], ['__proto__', 'constructor']]);
});

test('a source that does not fit in its memory budget is refused before anything is allocated, and the page carries on', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const file = h.generate({ kind: 'csv', rows: 100_000 });
    const tooSmall = h.open([file.id], { memoryBudget: 500_000 });
    const refused = await h.waitFor(tooSmall);
    // A budget that fits the file but not a sort over its text.
    const tight = h.open([file.id], { memoryBudget: 2_000_000, columns: h.columnTypes });
    const opened = await h.waitFor(tight);
    const source = h.get(tight);
    let sortError: { name?: string; code?: string; message?: string } | null = null;
    try {
      await source.getRows({ sort: [{ column: 'surname' }] }, { offset: 0, limit: 5 });
    } catch (error) {
      sortError = { name: (error as Error).name, code: (error as { code?: string }).code, message: (error as Error).message };
    }
    const after = await source.getRows({}, { offset: 3, limit: 2 });
    return {
      refused: { status: refused.status, error: refused.error, used: refused.memory.used },
      opened: opened.status,
      sortError,
      after: after.rows.map((r) => r.cells[0]),
      memory: source.getSnapshot().memory,
      status: source.getSnapshot().status,
    };
  });
  expect(result.refused.status).toBe('error');
  expect(result.refused.error).toMatchObject({ code: 'memory' });
  expect(result.refused.error?.message).toMatch(/memory budget/);
  expect(result.refused.used).toBe(0);
  expect(result.opened).toBe('ready');
  expect(result.sortError).toMatchObject({ code: 'memory' });
  expect(result.after).toEqual(['3', '4']); // the source still works after refusing a request
  expect(result.status).toBe('ready');
  expect(result.memory.peak).toBeLessThanOrEqual(result.memory.limit);
});

test('a source that is disposed while it is opening ends its worker and answers nothing further', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const h = window.harness;
    const file = h.generate({ kind: 'csv', megabytes: 40 });
    const id = h.open([file.id]);
    const source = h.get(id);
    const pending = source.getRows({}, { offset: 0, limit: 5 }).then(
      () => 'answered',
      (error: Error) => (error as { code?: string }).code ?? error.name,
    );
    source.dispose();
    const outcome = await pending;
    const later = await source.getRows({}, { offset: 0, limit: 5 }).then(
      () => 'answered',
      (error: Error) => (error as { code?: string }).code ?? error.name,
    );
    await h.sleep(50);
    return { outcome, later, live: h.workers.live() };
  });
  expect(['disposed', 'aborted', 'AbortError']).toContain(result.outcome);
  expect(result.later).toBe('disposed');
  expect(result.live).toBe(0);
});
