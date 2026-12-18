import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDataSource, WorkerSource } from '../index';
import { createInlineSource } from '../engine';
import { createServer } from './server';
import type { FromWorker, ToWorker } from './protocol';

afterEach(() => vi.unstubAllGlobals());

class FakeWorker {
  static all: FakeWorker[] = [];
  listeners: Record<string, Array<(event: unknown) => void>> = {};
  posted: Array<{ message: ToWorker; transfer: Transferable[] }> = [];
  terminated = false;
  constructor(readonly url: URL, readonly options: unknown) {
    FakeWorker.all.push(this);
  }
  addEventListener(type: string, handler: (event: unknown) => void) {
    (this.listeners[type] ??= []).push(handler);
  }
  postMessage(message: ToWorker, transfer: Transferable[]) {
    this.posted.push({ message, transfer });
  }
  terminate() {
    this.terminated = true;
  }
  emit(type: string, event: unknown) {
    for (const handler of this.listeners[type] ?? []) handler(event);
  }
}

describe('createDataSource', () => {
  it('says what to use instead where there are no Web Workers', () => {
    vi.stubGlobal('Worker', undefined);
    expect(() => createDataSource([new File(['a\n1\n'], 'a.csv')])).toThrowError(/createInlineSource/);
  });

  it('starts a module worker, sends the files with their names, and ends it on dispose', () => {
    FakeWorker.all.length = 0;
    vi.stubGlobal('Worker', FakeWorker);
    const source = createDataSource([new File(['a\n1\n'], 'a.csv')], { columns: { a: 'integer' }, cancelGraceMs: 10, maxRestarts: 0 });
    expect(source).toBeInstanceOf(WorkerSource);
    const worker = FakeWorker.all[0]!;
    expect(worker.options).toEqual({ type: 'module' });
    expect(worker.url.pathname).toMatch(/worker\.js$/);
    expect(worker.posted[0]!.message).toMatchObject({ t: 'open', options: { columns: { a: 'integer' } } });
    expect((worker.posted[0]!.message as Extract<ToWorker, { t: 'open' }>).files[0]!.name).toBe('a.csv');

    // a message from the worker reaches the source
    const snapshot = { ...source.getSnapshot(), status: 'ready' as const, rowCount: 1 };
    worker.emit('message', { data: { t: 'snapshot', snapshot } satisfies FromWorker });
    expect(source.getSnapshot()).toMatchObject({ status: 'ready', rowCount: 1 });

    // an error in the worker ends the source (no restarts allowed here)
    worker.emit('error', { message: 'boom' });
    expect(worker.terminated).toBe(true);
    expect(source.getSnapshot()).toMatchObject({ status: 'error', error: { code: 'worker-terminated' } });
    source.dispose();
  });

  it('treats a message that cannot be read as a failure of the worker', () => {
    FakeWorker.all.length = 0;
    vi.stubGlobal('Worker', FakeWorker);
    const source = createDataSource([new File(['a\n'], 'a.csv')], { maxRestarts: 0 });
    FakeWorker.all[0]!.emit('messageerror', {});
    expect(source.getSnapshot().status).toBe('error');
    source.dispose();
    const second = createDataSource([new File(['a\n'], 'a.csv')], { maxRestarts: 0 });
    FakeWorker.all[1]!.emit('error', { message: '' });
    expect(second.getSnapshot().error?.message).toMatch(/worker failed/);
    second.dispose();
  });
});

describe('createInlineSource', () => {
  it('opens in this thread and reports a refused file in its snapshot', async () => {
    const source = createInlineSource([new File(['a,b\n1,2\n'], 'a.csv')]);
    await new Promise<void>((resolve) => {
      const check = () => source.getSnapshot().status === 'ready' && resolve();
      source.subscribe(check);
      check();
    });
    expect(source.getSnapshot().rowCount).toBe(1);
    const bad = createInlineSource([new File(['{"a":1}'], 'x.json')]);
    await new Promise<void>((resolve) => {
      const check = () => bad.getSnapshot().status === 'error' && resolve();
      bad.subscribe(check);
      check();
    });
    expect(bad.getSnapshot().error).toMatchObject({ code: 'format' });
  });
});

describe('the worker side, asked wrongly', () => {
  const run = () => {
    const out: FromWorker[] = [];
    const server = createServer((m) => void out.push(m));
    const next = () => new Promise((r) => setTimeout(r, 5));
    return { out, server, next };
  };

  it('refuses requests before anything is opened, and unknown requests', async () => {
    const { out, server, next } = run();
    server.handle({ t: 'call', id: 1, method: 'getRows', args: [{}, { offset: 0, limit: 1 }] });
    server.handle({ t: 'export.start', id: 2, query: {}, options: {} });
    server.handle({ t: 'export.pull', id: 3 });
    server.handle({ t: 'cancel', id: 99 }); // nothing to cancel
    server.handle({ t: 'export.cancel', id: 98 });
    await next();
    expect(out).toEqual([
      expect.objectContaining({ t: 'error', id: 2, error: expect.objectContaining({ code: 'invalid-query' }) }),
      expect.objectContaining({ t: 'error', id: 3 }),
      expect.objectContaining({ t: 'error', id: 1, error: expect.objectContaining({ code: 'invalid-query' }) }),
    ]);
    server.handle({ t: 'open', files: [{ blob: new Blob(['a\n1\n']), name: 'a.csv' }], options: {} });
    await new Promise((r) => setTimeout(r, 30));
    out.length = 0;
    server.handle({ t: 'call', id: 4, method: 'nope' as never, args: [] });
    await next();
    expect(out[0]).toMatchObject({ t: 'error', id: 4, error: { code: 'unsupported' } });
    server.handle({ t: 'dispose' });
    server.handle({ t: 'open', files: [{ blob: new Blob(['a\n1\n']), name: 'a.csv' }], options: {} }); // a second open replaces the first
    server.handle({ t: 'dispose' });
  });

  it('reports a failure while an export is being read, and a pull for an export that is over', async () => {
    const { out, server, next } = run();
    server.handle({ t: 'open', files: [{ blob: new Blob(['a\n1\n2\n']), name: 'a.csv' }], options: {} });
    await new Promise((r) => setTimeout(r, 30));
    server.handle({ t: 'export.start', id: 5, query: { sort: [{ column: 'nope' }] }, options: { mode: 'raw' } });
    await next();
    out.length = 0;
    server.handle({ t: 'export.pull', id: 5 });
    await next();
    expect(out[0]).toMatchObject({ t: 'error', id: 5, error: { code: 'invalid-query' } });
    out.length = 0;
    server.handle({ t: 'export.pull', id: 5 }); // the export is gone now
    await next();
    expect(out[0]).toMatchObject({ t: 'error', id: 5, error: { code: 'aborted' } });

    // a whole export, then a pull after its end
    out.length = 0;
    server.handle({ t: 'export.start', id: 7, query: {}, options: { mode: 'raw' } });
    await next();
    for (let i = 0; i < 3; i++) {
      server.handle({ t: 'export.pull', id: 7 });
      await next();
    }
    expect(out.some((m) => m.t === 'chunk' && m.bytes === null)).toBe(true);
    server.handle({ t: 'dispose' });
  });
});
