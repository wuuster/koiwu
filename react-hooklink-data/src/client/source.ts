// The page's side: a data source that talks to an engine over a transport (a worker in the browser).
// Every request has an id; a reply for a request nobody is waiting for any more is dropped. Cancelling is a
// message the worker answers within a slice; only if it does not answer is the worker ended and made again, and
// then the edits are replayed from a log kept here.
import { AbortError, DataError, WorkerTerminatedError, fromErrorInfo, toErrorInfo } from '../engine/errors';
import type {
  AggregateRow,
  AggregateSpec,
  ChartResult,
  ChartSpec,
  ColumnSpec,
  ColumnType,
  DataSource,
  DataSourceCapabilities,
  EditResult,
  ExportOptions,
  OpenOptions,
  Patch,
  Query,
  RequestOptions,
  Rows,
  Snapshot,
  Stats,
} from '../types';
import type { CallMethod, FromWorker, Transport, TransportFactory } from './protocol';

export interface SourceOptions {
  /** How long a cancelled request may take to stop before the worker is ended and made again. Default 2000 ms. */
  cancelGraceMs?: number;
  /** How many times a crashed or stuck worker is replaced before the source gives up. Default 2. */
  maxRestarts?: number;
}

interface Pending {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
}

type Logged = { kind: 'apply'; patches: Patch[] } | { kind: 'undo' } | { kind: 'redo' } | { kind: 'type'; column: string; spec: ColumnSpec | ColumnType };

const OPENING: Snapshot = {
  status: 'opening',
  revision: 0,
  columns: [],
  rowCount: 0,
  progress: 0,
  files: [],
  issues: { items: [], counts: {}, capped: false },
  incomplete: false,
  error: null,
  memory: { used: 0, peak: 0, limit: 0 },
  edits: { count: 0, canUndo: false, canRedo: false },
  warnings: {},
};

export class WorkerSource implements DataSource {
  readonly capabilities: DataSourceCapabilities = { edit: true, export: true, aggregate: true, live: false, ordered: true };

  private transport: Transport;
  private snapshot: Snapshot = OPENING;
  private readonly listeners = new Set<() => void>();
  private readonly pending = new Map<number, Pending>();
  private readonly cancelled = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly exportWaiters = new Map<number, { resolve: (bytes: Uint8Array | null) => void; reject: (error: Error) => void }>();
  private nextId = 1;
  private restarts = 0;
  private raw: Snapshot = OPENING;
  private restoring = false;
  private disposed = false;
  private gaveUp: Error | null = null;
  private gate: Promise<void> = Promise.resolve();
  private readonly log: Logged[] = [];
  private logBytes = 0;
  private logLost = false;
  private readonly cancelGraceMs: number;
  private readonly maxRestarts: number;

  /** What was opened, as it was when it was opened: a replacement worker opens this, not whatever the caller has changed since. */
  private readonly files: File[];
  private readonly options: OpenOptions;

  constructor(
    files: File[],
    options: OpenOptions,
    private readonly factory: TransportFactory,
    source: SourceOptions = {},
  ) {
    this.files = [...files];
    this.options = structuredClone(options);
    this.cancelGraceMs = source.cancelGraceMs ?? 2000;
    this.maxRestarts = source.maxRestarts ?? 2;
    this.transport = this.spawn();
  }

  // ---- transport ---------------------------------------------------------------------------------------------

  private spawn(): Transport {
    const transport = this.factory();
    transport.onMessage((message) => {
      if (transport === this.transport) this.receive(message);
    });
    transport.onFailure((error) => {
      if (transport === this.transport) this.failed(error);
    });
    transport.post({ t: 'open', files: this.files.map((file) => ({ blob: file, name: file.name })), options: this.options });
    return transport;
  }

  private receive(message: FromWorker) {
    switch (message.t) {
      case 'snapshot':
        this.raw = message.snapshot;
        this.compose();
        break;
      case 'result': {
        const cancel = this.cancelled.get(message.id);
        if (cancel !== undefined) {
          clearTimeout(cancel);
          this.cancelled.delete(message.id);
          break;
        }
        const pending = this.pending.get(message.id);
        this.pending.delete(message.id);
        pending?.resolve(message.value);
        break;
      }
      case 'error': {
        const cancel = this.cancelled.get(message.id);
        if (cancel !== undefined) {
          clearTimeout(cancel);
          this.cancelled.delete(message.id);
          break;
        }
        const waiter = this.exportWaiters.get(message.id);
        if (waiter) {
          this.exportWaiters.delete(message.id);
          waiter.reject(fromErrorInfo(message.error));
          break;
        }
        const pending = this.pending.get(message.id);
        this.pending.delete(message.id);
        pending?.reject(fromErrorInfo(message.error));
        break;
      }
      case 'chunk': {
        const waiter = this.exportWaiters.get(message.id);
        this.exportWaiters.delete(message.id);
        waiter?.resolve(message.bytes);
        break;
      }
    }
  }

  private emit() {
    for (const listener of [...this.listeners]) listener();
  }

  /** The worker's snapshot, except that a source whose edits are still being brought back is not ready yet. */
  private compose() {
    const raw = this.raw;
    this.snapshot = { ...raw, status: this.restoring && raw.status === 'ready' ? 'opening' : raw.status, restarts: this.restarts };
    this.emit();
  }

  /** The worker crashed, broke, or would not stop. Replace it, and bring the edits back, or give up. */
  private failed(cause: Error) {
    if (this.disposed) return;
    const error = new WorkerTerminatedError(cause.message);
    this.transport.terminate();
    for (const timer of this.cancelled.values()) clearTimeout(timer);
    this.cancelled.clear();
    for (const pending of this.pending.values()) pending.reject(error);
    this.pending.clear();
    for (const waiter of this.exportWaiters.values()) waiter.reject(error);
    this.exportWaiters.clear();
    if (this.restarts >= this.maxRestarts) {
      this.gaveUp = new WorkerTerminatedError(`the worker stopped ${this.restarts + 1} times; ${cause.message}`);
      this.snapshot = { ...this.snapshot, status: 'error', error: toErrorInfo(this.gaveUp), restarts: this.restarts };
      this.emit();
      return;
    }
    this.restarts++;
    this.raw = OPENING;
    this.restoring = true;
    this.compose();
    this.transport = this.spawn();
    this.gate = this.restore();
  }

  /** Waits for the new worker to be ready, then replays what was edited. */
  private async restore() {
    try {
      await new Promise<void>((resolve, reject) => {
        const check = () => {
          if (this.raw.status === 'ready') resolve();
          else if (this.raw.status === 'error') reject(fromErrorInfo(this.raw.error!));
          else return false;
          this.listeners.delete(check);
          return true;
        };
        if (!check()) this.listeners.add(check);
      });
      if (this.logLost) throw new WorkerTerminatedError('the worker stopped and the edits were too many to bring back');
      for (const entry of this.log) {
        if (entry.kind === 'apply') await this.send('edit.apply', [entry.patches, {}]);
        else if (entry.kind === 'undo') await this.send('edit.undo', []);
        else if (entry.kind === 'redo') await this.send('edit.redo', []);
        else await this.send('setColumnType', [entry.column, entry.spec]);
      }
      this.restoring = false;
    } catch (error) {
      if (this.disposed) return;
      this.restoring = false;
      this.snapshot = { ...this.raw, status: 'error', error: toErrorInfo(error), restarts: this.restarts };
      this.emit();
      return;
    }
    this.compose();
  }

  // ---- requests ---------------------------------------------------------------------------------------------

  private send(method: CallMethod, args: unknown[], signal?: AbortSignal): Promise<unknown> {
    if (this.disposed) return Promise.reject(new DataError('disposed', 'this data source has been disposed'));
    if (this.gaveUp) return Promise.reject(this.gaveUp);
    if (signal?.aborted) return Promise.reject(new AbortError());
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      let onAbort: (() => void) | undefined;
      const settle = () => onAbort && signal?.removeEventListener('abort', onAbort);
      this.pending.set(id, {
        resolve: (value) => (settle(), resolve(value)),
        reject: (error) => (settle(), reject(error)),
      });
      if (signal) {
        onAbort = () => {
          if (!this.pending.delete(id)) return;
          // Tell the worker, and answer the caller now. If the worker does not stop, it is replaced.
          this.cancelled.set(
            id,
            setTimeout(() => {
              this.cancelled.delete(id);
              this.failed(new Error(`the worker did not stop ${method} within ${this.cancelGraceMs} ms`));
            }, this.cancelGraceMs),
          );
          this.transport.post({ t: 'cancel', id });
          reject(new AbortError());
        };
        signal.addEventListener('abort', onAbort, { once: true });
      }
      this.transport.post({ t: 'call', id, method, args });
    });
  }

  private async request<T>(method: CallMethod, args: unknown[], signal?: AbortSignal): Promise<T> {
    // wait for a worker that is being restored, including one that fails while we wait
    for (let gate = this.gate; ; gate = this.gate) {
      await gate;
      if (gate === this.gate) break;
    }
    return (await this.send(method, args, signal)) as T;
  }

  private remember(entry: Logged) {
    if (this.logLost) return;
    const bytes = entry.kind === 'apply' ? entry.patches.reduce((sum, p) => sum + (p.value.length + p.column.length) * 2 + 64, 0) : 128;
    this.logBytes += bytes;
    if (this.logBytes > (this.options.historyBytes ?? 32 * 1024 * 1024)) {
      this.logLost = true;
      this.log.length = 0;
      return;
    }
    this.log.push(entry);
  }

  // ---- the DataSource interface -----------------------------------------------------------------------------

  subscribe(listener: () => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  getSnapshot() {
    return this.snapshot;
  }

  getRows(query: Query, range: { offset: number; limit: number; columns?: string[] }, options: RequestOptions = {}): Promise<Rows> {
    return this.request<Rows>('getRows', [query, range], options.signal);
  }

  stats(column: string, query: Query, options: RequestOptions & { unique?: boolean; meanScale?: number } = {}): Promise<Stats & { revision: number }> {
    const { signal, ...rest } = options;
    return this.request('stats', [column, query, rest], signal);
  }

  aggregate(spec: AggregateSpec, query: Query, options: RequestOptions = {}): Promise<{ revision: number; groups: AggregateRow[]; truncated: boolean }> {
    return this.request('aggregate', [spec, query], options.signal);
  }

  chart(spec: ChartSpec, query: Query, options: RequestOptions = {}): Promise<ChartResult> {
    return this.request('chart', [spec, query], options.signal);
  }

  readonly edit = {
    apply: async (patches: Patch[], options: { revision?: number } = {}): Promise<EditResult> => {
      // the log keeps its own copy, made now: the caller may change its objects after the call, and a replay must use what was sent
      const copy = patches.map((p) => ({ ...p }));
      const result = await this.request<EditResult>('edit.apply', [copy, options]);
      this.remember({ kind: 'apply', patches: copy });
      return result;
    },
    undo: async (): Promise<EditResult> => {
      const result = await this.request<EditResult>('edit.undo', []);
      if (result.applied > 0) this.remember({ kind: 'undo' });
      return result;
    },
    redo: async (): Promise<EditResult> => {
      const result = await this.request<EditResult>('edit.redo', []);
      if (result.applied > 0) this.remember({ kind: 'redo' });
      return result;
    },
  };

  async setColumnType(column: string, spec: ColumnSpec | ColumnType): Promise<void> {
    const copy = typeof spec === 'string' ? spec : structuredClone(spec);
    await this.request('setColumnType', [column, copy]);
    this.remember({ kind: 'type', column, spec: copy });
  }

  export(query: Query, options: ExportOptions = {}): ReadableStream<Uint8Array> {
    const { signal, ...rest } = options;
    const id = this.nextId++;
    let started = false;
    let owner: Transport | null = null; // an export lives in the worker that started it, not in a replacement
    const stop = () => {
      this.exportWaiters.delete(id);
      const starting = this.pending.get(id);
      this.pending.delete(id);
      starting?.reject(new AbortError()); // a start that is still waiting for the worker does not wait forever
      if (!this.disposed && owner === this.transport) this.transport.post({ t: 'export.cancel', id });
    };
    return new ReadableStream<Uint8Array>({
      start: async (controller) => {
        if (signal?.aborted) {
          controller.error(new AbortError()); // nothing is asked of the worker
          return;
        }
        signal?.addEventListener('abort', () => {
          stop();
          controller.error(new AbortError());
        }, { once: true });
        await this.gate;
        if (signal?.aborted) return;
        owner = this.transport;
        await new Promise<void>((resolve, reject) => {
          this.pending.set(id, { resolve: () => resolve(), reject });
          this.transport.post({ t: 'export.start', id, query, options: rest });
        }).then(
          () => void (started = true),
          (error: unknown) => controller.error(error),
        );
      },
      pull: async (controller) => {
        if (!started) return;
        try {
          if (owner !== this.transport) throw new WorkerTerminatedError('the worker that was writing this export has been replaced');
          const bytes = await new Promise<Uint8Array | null>((resolve, reject) => {
            this.exportWaiters.set(id, { resolve, reject });
            this.transport.post({ t: 'export.pull', id });
          });
          if (bytes === null) controller.close();
          else controller.enqueue(bytes);
        } catch (error) {
          controller.error(error);
        }
      },
      cancel: () => stop(),
    });
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const error = new DataError('disposed', 'this data source has been disposed');
    for (const pending of this.pending.values()) pending.reject(error);
    this.pending.clear();
    for (const waiter of this.exportWaiters.values()) waiter.reject(error);
    this.exportWaiters.clear();
    for (const timer of this.cancelled.values()) clearTimeout(timer);
    this.cancelled.clear();
    this.transport.post({ t: 'dispose' });
    this.transport.terminate();
    this.listeners.clear();
  }
}
