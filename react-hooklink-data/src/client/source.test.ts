import { describe, expect, it } from 'vitest';
import { WorkerSource, type SourceOptions } from './source';
import type { DataSource, OpenOptions, Query, Snapshot } from '../types';
import { createChannelTransport, type ChannelControls } from '../test-support/channel';
import { rng } from '../test-support/random';

const file = (text: string, name = 'data.csv') => new File([text], name);

function start(files: File[], options: OpenOptions = {}, source: SourceOptions = {}) {
  const made: ChannelControls[] = [];
  const result = new WorkerSource(files, options, () => {
    const { transport, controls } = createChannelTransport();
    made.push(controls);
    return transport;
  }, source);
  return { source: result, made };
}

const until = (source: DataSource, test: (s: Snapshot) => boolean, ms = 4000) =>
  new Promise<Snapshot>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`timed out; the snapshot is ${JSON.stringify(source.getSnapshot()).slice(0, 300)}`)), ms);
    const check = () => {
      if (test(source.getSnapshot())) {
        clearTimeout(timer);
        off();
        resolve(source.getSnapshot());
      }
    };
    const off = source.subscribe(check);
    check();
  });
const ready = (source: DataSource) => until(source, (s) => s.status === 'ready');
const page = (source: DataSource, query: Query = {}, offset = 0, limit = 100) => source.getRows(query, { offset, limit });

const numbers = (n: number) => 'n,t\n' + Array.from({ length: n }, (_, i) => `${i},t${i % 9}`).join('\n') + '\n';

describe('a source over a channel', () => {
  it('opens in the other thread, shows progress, and answers requests', async () => {
    const { source } = start([file('name,age\nAnn,30\nBo,25\nCy,41\n')], { columns: { age: 'integer' } });
    expect(source.getSnapshot().status).toBe('opening');
    const snap = await ready(source);
    expect(snap).toMatchObject({ rowCount: 3, restarts: 0 });
    expect(snap.columns.map((c) => [c.key, c.type])).toEqual([['name', 'text'], ['age', 'integer']]);
    const sorted = await page(source, { sort: [{ column: 'age', direction: 'desc' }] });
    expect(sorted.rows.map((r) => r.cells[0])).toEqual(['Cy', 'Ann', 'Bo']);
    expect(await source.stats!('age', {})).toMatchObject({ sum: '96', count: 3 });
    expect((await source.aggregate!({ groupBy: 'name' }, {})).groups).toHaveLength(3);
    await source.setColumnType!('age', 'text');
    expect(source.getSnapshot().columns[1]!.type).toBe('text');
    source.dispose();
  });

  it('reports a file that cannot be opened as an error in the snapshot, with its code', async () => {
    const { source } = start([file('{"a":1}', 'x.json')]);
    const snap = await until(source, (s) => s.status === 'error');
    expect(snap.error).toMatchObject({ code: 'format' });
    await expect(page(source)).rejects.toMatchObject({ code: 'invalid-query' });
    source.dispose();
  });

  it('answers a cancelled request at once, tells the worker, and drops the late reply', async () => {
    const { source, made } = start([file(numbers(120_000))], { columns: { n: 'integer' } });
    await ready(source);
    const controller = new AbortController();
    const started = performance.now();
    const pending = source.getRows({ sort: [{ column: 't' }] }, { offset: 0, limit: 10 }, { signal: controller.signal });
    setTimeout(() => controller.abort(), 5);
    await expect(pending).rejects.toMatchObject({ code: 'aborted' });
    expect(performance.now() - started).toBeLessThan(150);
    expect(made[0]!.sent.some((m) => m.t === 'cancel')).toBe(true);
    // an aborted-before-start signal is refused without a message
    const before = made[0]!.sent.length;
    await expect(source.getRows({}, { offset: 0, limit: 1 }, { signal: AbortSignal.abort() })).rejects.toMatchObject({ code: 'aborted' });
    expect(made[0]!.sent.length).toBe(before);
    // the worker's acknowledgement does not disturb the next request, and no worker was replaced
    expect((await page(source, {}, 0, 3)).rows).toHaveLength(3);
    expect(source.getSnapshot().restarts).toBe(0);
    source.dispose();
  });

  it('answers 100 overlapping, mostly cancelled, filter changes, each with its own result', async () => {
    const random = rng(5);
    const { source } = start([file(numbers(30_000))], { columns: { n: 'integer' } });
    await ready(source);
    const jobs = Array.from({ length: 100 }, (_, i) => {
      const bound = Math.floor(random() * 30_000);
      const controller = new AbortController();
      const outcome = source
        .getRows({ filters: [{ column: 'n', op: 'lt', value: String(bound) }] }, { offset: 0, limit: 3 }, { signal: controller.signal })
        .then((rows) => ({ rows }), (error: { code?: string }) => ({ error }));
      if (i % 4 !== 0) setTimeout(() => controller.abort(), i % 5); // the ones nobody cancels are every fourth
      return { bound, outcome };
    });
    let answered = 0;
    for (const { bound, outcome } of jobs) {
      const result = await outcome;
      if ('error' in result) expect(result.error.code).toBe('aborted');
      else {
        answered++;
        expect(result.rows.total).toBe(bound); // the total for its own filter, not for a later or earlier one
        expect(result.rows.rows.map((r) => Number(r.cells[0]))).toEqual(Array.from({ length: Math.min(3, bound) }, (_, k) => k));
      }
    }
    expect(answered).toBeGreaterThanOrEqual(25);
    source.dispose();
  });
});

describe('a worker that fails', () => {
  const edited = async (source: DataSource) => (await page(source, {}, 0, 3)).rows.map((r) => r.cells[1]);

  it('is replaced when it crashes, and the edits come back, undo history included', async () => {
    const { source, made } = start([file(numbers(50))], { columns: { n: 'integer' } });
    await ready(source);
    await source.edit!.apply([{ row: 0, column: 't', value: 'first' }]);
    await source.edit!.apply([{ row: 1, column: 't', value: 'second' }]);
    await source.edit!.apply([{ row: 2, column: 't', value: 'third' }]);
    await source.edit!.undo();
    expect(await edited(source)).toEqual(['first', 'second', 't2']);

    made[0]!.crash(new Error('boom'));
    expect(source.getSnapshot()).toMatchObject({ status: 'opening', restarts: 1 });
    expect(made).toHaveLength(2);
    expect(made[0]!.terminated).toBe(true);
    await ready(source);
    expect(await edited(source)).toEqual(['first', 'second', 't2']); // requests wait until the edits are back
    expect(source.getSnapshot().edits).toEqual({ count: 2, canUndo: true, canRedo: true });
    await source.edit!.redo();
    expect(await edited(source)).toEqual(['first', 'second', 'third']);
    source.dispose();
  });

  it('HL-82: the edits it brings back are the ones that were sent, not objects the caller changed afterwards', async () => {
    const { source, made } = start([file(numbers(5))], { columns: { n: 'integer' } });
    await ready(source);
    const patches = [{ row: 0, column: 't', value: 'first' }];
    await source.edit!.apply(patches);
    patches[0]!.value = 'changed later';
    patches.push({ row: 1, column: 't', value: 'added later' });
    const spec = { type: 'decimal' as const, scale: 2 };
    await source.setColumnType!('n', spec);
    spec.scale = 6;
    made[0]!.crash();
    await ready(source);
    expect((await page(source, {}, 0, 2)).rows.map((r) => r.cells[1])).toEqual(['first', 't1']);
    expect(source.getSnapshot().columns.find((c) => c.key === 'n')).toMatchObject({ type: 'decimal', scale: 2 });
    source.dispose();
  });

  it('HL-108: the replacement worker opens what was opened, not what the caller changed since', async () => {
    const files = [file(numbers(5))];
    const options = { columns: { n: { type: 'decimal' as const, scale: 2, trueValues: ['yes'] } }, limits: { maxRecordBytes: 1_000_000 } };
    const { source, made } = start(files, options);
    await ready(source);
    options.columns.n.scale = 6;
    options.columns.n.trueValues.push('changed later');
    options.limits.maxRecordBytes = 5;
    files.push(file('x'));
    made[0]!.crash();
    await ready(source);
    const again = made[1]!.sent.find((m) => m.t === 'open') as unknown as { files: unknown[]; options: OpenOptions };
    expect(again.options).toEqual({ columns: { n: { type: 'decimal', scale: 2, trueValues: ['yes'] } }, limits: { maxRecordBytes: 1_000_000 } });
    expect(again.files).toHaveLength(1);
    source.dispose();
  });

  it('HL-108: a column type that was set comes back as it was set, nested lists included', async () => {
    const { source, made } = start([file(numbers(5))], { columns: { n: 'integer' } });
    await ready(source);
    const spec = { type: 'boolean' as const, trueValues: ['t0'], falseValues: ['t1'] };
    await source.setColumnType!('t', spec);
    spec.trueValues.push('t1', 't2');
    made[0]!.crash();
    await ready(source);
    const replayed = made[1]!.sent.find((m) => m.t === 'call' && (m as unknown as { method: string }).method === 'setColumnType') as unknown as { args: [string, { trueValues: string[] }] };
    expect(replayed.args[1].trueValues).toEqual(['t0']);
    source.dispose();
  });

  it('rejects what was waiting with a worker-terminated error', async () => {
    const { source, made } = start([file(numbers(100_000))], { columns: { n: 'integer' } });
    await ready(source);
    const waiting = page(source, { sort: [{ column: 't' }] });
    await new Promise((r) => setTimeout(r, 0)); // the request is with the worker now
    expect(made[0]!.sent.some((m) => m.t === 'call')).toBe(true);
    made[0]!.crash();
    await expect(waiting).rejects.toMatchObject({ code: 'worker-terminated' });
    await ready(source);
    expect((await page(source, {}, 0, 2)).rows).toHaveLength(2);
    source.dispose();
  });

  it('is replaced when it does not stop after being told to', async () => {
    const { source, made } = start([file(numbers(150_000))], { columns: { n: 'integer' } }, { cancelGraceMs: 20 });
    await ready(source);
    made[0]!.ignoreCancel = true;
    const controller = new AbortController();
    const pending = source.getRows({ sort: [{ column: 't' }] }, { offset: 0, limit: 5 }, { signal: controller.signal });
    setTimeout(() => controller.abort(), 5);
    await expect(pending).rejects.toMatchObject({ code: 'aborted' });
    await until(source, (s) => s.restarts === 1);
    expect(made).toHaveLength(2);
    expect(made[0]!.terminated).toBe(true);
    await ready(source);
    expect((await page(source, {}, 0, 2)).rows).toHaveLength(2);
    source.dispose();
  });

  it('does not replace a worker that stops in time', async () => {
    const { source } = start([file(numbers(150_000))], { columns: { n: 'integer' } }, { cancelGraceMs: 2000 });
    await ready(source);
    const controller = new AbortController();
    const pending = source.getRows({ sort: [{ column: 't' }] }, { offset: 0, limit: 5 }, { signal: controller.signal });
    setTimeout(() => controller.abort(), 5);
    await expect(pending).rejects.toMatchObject({ code: 'aborted' });
    await new Promise((r) => setTimeout(r, 60));
    expect(source.getSnapshot().restarts).toBe(0);
    source.dispose();
  });

  it('gives up after too many failures and says so', async () => {
    const { source, made } = start([file(numbers(20))], {}, { maxRestarts: 1 });
    await ready(source);
    made[0]!.crash();
    await ready(source);
    made[1]!.crash(new Error('again'));
    expect(source.getSnapshot()).toMatchObject({ status: 'error', error: { code: 'worker-terminated' } });
    await expect(page(source)).rejects.toBeDefined();
    source.dispose();
  });

  it('says the edits could not be brought back when there were too many to keep', async () => {
    const { source, made } = start([file(numbers(50))], { columns: { n: 'integer' }, historyBytes: 2000 });
    await ready(source);
    for (let i = 0; i < 20; i++) await source.edit!.apply([{ row: i, column: 't', value: 'x'.repeat(50) }]);
    made[0]!.crash();
    const snap = await until(source, (s) => s.status === 'error');
    expect(snap.error).toMatchObject({ code: 'worker-terminated', message: expect.stringContaining('edits') });
    source.dispose();
  });

  it('brings a column type back too', async () => {
    const { source, made } = start([file(numbers(10))]);
    await ready(source);
    await source.setColumnType!('n', 'integer');
    made[0]!.crash();
    const snap = await ready(source);
    expect(snap.columns[0]).toMatchObject({ key: 'n', type: 'integer' });
    source.dispose();
  });
});

describe('export over a channel', () => {
  const read = async (stream: ReadableStream<Uint8Array>) => {
    const decoder = new TextDecoder('utf-8', { ignoreBOM: true });
    let text = '';
    const reader = stream.getReader();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return text;
      text += decoder.decode(value, { stream: true });
    }
  };

  it('streams the same bytes the engine writes, in pieces', async () => {
    const { source } = start([file(numbers(5000))], { columns: { n: 'integer' } });
    await ready(source);
    const text = await read(source.export!({ sort: [{ column: 'n', direction: 'desc' }] }, { mode: 'raw' }));
    const lines = text.trim().split('\r\n');
    expect(lines).toHaveLength(5001);
    expect(lines[0]).toBe('n,t');
    expect(lines[1]).toBe('4999,t' + (4999 % 9));
    source.dispose();
  });

  it('stops when cancelled or aborted, and says why when the data changed', async () => {
    const { source, made } = start([file(numbers(60000))], { columns: { n: 'integer' } });
    await ready(source);
    const reader = source.export!({}, { mode: 'raw' }).getReader();
    await reader.read();
    await reader.cancel();
    expect(made[0]!.sent.some((m) => m.t === 'export.cancel')).toBe(true);

    const controller = new AbortController();
    const aborted = source.export!({}, { mode: 'raw', signal: controller.signal }).getReader();
    await aborted.read();
    controller.abort();
    await expect(aborted.read()).rejects.toMatchObject({ code: 'aborted' });

    const stale = source.export!({}, { mode: 'raw' }).getReader();
    await stale.read();
    await source.edit!.apply([{ row: 0, column: 't', value: 'changed' }]);
    // a piece already on its way may still arrive; the export must not finish as if nothing had happened
    const outcome = await (async () => {
      for (let i = 0; i < 40; i++) {
        const next = await stale.read().then((r) => (r.done ? 'done' : null), (error: { code?: string }) => error.code ?? 'error');
        if (next) return next;
      }
      return 'ran on';
    })();
    expect(outcome).toBe('stale');
    source.dispose();
  });

  it('fails clearly for a query that cannot be answered', async () => {
    const { source } = start([file(numbers(10))]);
    await ready(source);
    await expect(source.export!({ sort: [{ column: 'nope' }] }, { mode: 'raw' }).getReader().read()).rejects.toMatchObject({ code: 'invalid-query' });
    source.dispose();
  });

  it('is ended with a worker-terminated error when the worker dies', async () => {
    const { source, made } = start([file(numbers(6000))]);
    await ready(source);
    const reader = source.export!({}, { mode: 'raw' }).getReader();
    await reader.read();
    made[0]!.crash();
    await expect(reader.read()).rejects.toMatchObject({ code: 'worker-terminated' });
    source.dispose();
  });
});

describe('being disposed', () => {
  it('rejects what is waiting, ends the worker, and refuses new requests', async () => {
    const { source, made } = start([file(numbers(100_000))], { columns: { n: 'integer' } });
    await ready(source);
    const waiting = page(source, { sort: [{ column: 't' }] });
    source.dispose();
    await expect(waiting).rejects.toMatchObject({ code: 'disposed' });
    expect(made[0]!.terminated).toBe(true);
    expect(made[0]!.sent.at(-1)).toEqual({ t: 'dispose' });
    await expect(page(source)).rejects.toMatchObject({ code: 'disposed' });
    source.dispose(); // twice is fine
  });

  it('tells listeners about snapshots until it is disposed, and stops after', async () => {
    const { source } = start([file(numbers(10))]);
    let calls = 0;
    source.subscribe(() => calls++);
    await ready(source);
    expect(calls).toBeGreaterThan(0);
    source.dispose();
    const after = calls;
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toBe(after);
  });
});

describe('HL-91: an export that is already cancelled', () => {
  it('never reaches the worker', async () => {
    const { source, made } = start([file(numbers(20))], { columns: { n: 'integer' } });
    await ready(source);
    const controller = new AbortController();
    controller.abort();
    const stream = source.export!({}, { signal: controller.signal });
    await expect(stream.getReader().read()).rejects.toMatchObject({ name: 'AbortError' });
    expect(made[0]!.sent.some((m) => m.t === 'export.start')).toBe(false);
    source.dispose();
  });

  it('cancelled right after it is made, before the worker has been asked: it is not started afterwards', async () => {
    const { source, made } = start([file(numbers(20))], { columns: { n: 'integer' } });
    await ready(source);
    const controller = new AbortController();
    const stream = source.export!({}, { signal: controller.signal });
    controller.abort();
    await expect(stream.getReader().read()).rejects.toMatchObject({ name: 'AbortError' });
    await new Promise((r) => setTimeout(r, 20));
    expect(made[0]!.sent.some((m) => m.t === 'export.start')).toBe(false);
    source.dispose();
  });
});
