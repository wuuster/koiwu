// The page the browser tests drive. It runs the real package (the build, with its real worker) and exposes a small
// harness on `window`, so a test can make a file, open it, and time what happens, all inside the page. Timing inside
// the page keeps the test runner's own round trips out of the numbers.
import {
  WorkerSource,
  createDataSource,
  createWorkerTransport,
  type DataSource,
  type OpenOptions,
  type Snapshot,
  type SourceOptions,
  type ToWorker,
  type Transport,
} from '@koiwu/react-hooklink-data';
import { COLUMN_TYPES, HEADERS, csvLine, jsonLine, mix, rowFor } from '../gen';

// --- Count the workers the package starts, so a test can see that they really end. ---------------------------------

const NativeWorker = window.Worker;
const liveWorkers = new Set<Worker>();
const workerLog: Array<{ url: string; type: string | undefined }> = [];
let createdWorkers = 0;
let messagesReceived = 0;

class TrackedWorker extends NativeWorker {
  constructor(url: string | URL, options?: WorkerOptions) {
    super(url, options);
    createdWorkers++;
    liveWorkers.add(this);
    workerLog.push({ url: String(url), type: options?.type });
    this.addEventListener('message', () => messagesReceived++);
  }
  override terminate() {
    liveWorkers.delete(this);
    super.terminate();
  }
}
window.Worker = TrackedWorker;

// --- Test data. The right answers are known from the row number, not read back from the engine. --------------------

export interface GenSpec {
  kind: 'csv' | 'ndjson' | 'json';
  /** Stop after about this many megabytes... */
  megabytes?: number;
  /** ...or after exactly this many rows. */
  rows?: number;
  name?: string;
}
export interface FileInfo {
  id: string;
  name: string;
  size: number;
  rows: number;
}

const files = new Map<string, File>();
const sources = new Map<string, DataSource>();
const ignoreCancel = new Set<string>();
let counter = 0;

function register(name: string, parts: BlobPart[], rows: number): FileInfo {
  const id = `f${++counter}`;
  const file = new File(parts, name);
  files.set(id, file);
  return { id, name, size: file.size, rows };
}

function generate({ kind, megabytes, rows, name }: GenSpec): FileInfo {
  const target = rows === undefined ? (megabytes ?? 1) * 1048576 : Infinity;
  const parts: Blob[] = [];
  let size = 0;
  let id = 0;
  const push = (text: string) => {
    const blob = new Blob([text]);
    parts.push(blob);
    size += blob.size;
  };
  if (kind === 'csv') push(HEADERS.join(',') + '\n');
  if (kind === 'json') push('[\n');
  while (size < target && (rows === undefined || id < rows)) {
    let text = '';
    for (let k = 0; k < 4000 && (rows === undefined || id < rows); k++, id++) {
      const row = rowFor(id);
      if (kind === 'csv') text += csvLine(row);
      else if (kind === 'ndjson') text += jsonLine(row) + '\n';
      else text += (id === 0 ? '' : ',\n') + jsonLine(row);
    }
    push(text);
  }
  if (kind === 'json') push('\n]\n');
  const extension = kind === 'csv' ? 'csv' : kind === 'ndjson' ? 'ndjson' : 'json';
  return register(name ?? `generated.${extension}`, parts, id);
}

function fileList(ids: string[]): File[] {
  return ids.map((id) => {
    const file = files.get(id);
    if (!file) throw new Error(`no such file: ${id}`);
    return file;
  });
}

function track(source: DataSource): string {
  const id = `s${++counter}`;
  sources.set(id, source);
  return id;
}

// --- The harness ---------------------------------------------------------------------------------------------------

const harness = {
  files,
  sources,

  workers: {
    created: () => createdWorkers,
    live: () => liveWorkers.size,
    log: () => workerLog.slice(),
    messages: () => messagesReceived,
  },

  generate,
  /** A file from text or bytes. */
  makeFile(name: string, parts: Array<string | number[]>): FileInfo {
    return register(name, parts.map((p) => (typeof p === 'string' ? p : new Uint8Array(p))), 0);
  },
  /** The files chosen in the page's file input (a test sets them from disk). */
  picked(): FileInfo[] {
    const input = document.getElementById('picker') as HTMLInputElement;
    return Array.from(input.files ?? [], (file) => {
      const id = `f${++counter}`;
      files.set(id, file);
      return { id, name: file.name, size: file.size, rows: 0 };
    });
  },
  /** A file of random bytes (a picture, say, that someone named `.csv`). */
  makeNoise(name: string, bytes: number, seed = 1): FileInfo {
    const data = new Uint8Array(bytes);
    let a = seed >>> 0;
    for (let i = 0; i < bytes; i++) {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      data[i] = (t ^ (t >>> 14)) & 255;
    }
    return register(name, [data], 0);
  },

  /** Opens files in the package's own worker, the way an app does. */
  open(ids: string[], options: OpenOptions & SourceOptions = {}): string {
    return track(createDataSource(fileList(ids), options));
  },
  /** The same, with a worker that never acknowledges a cancel, so that the client has to end it and start another. */
  openStubborn(ids: string[], options: OpenOptions & SourceOptions = {}): string {
    const { cancelGraceMs, maxRestarts, ...open } = options;
    let sourceId = '';
    const factory = (): Transport => {
      const real = createWorkerTransport();
      return {
        post: (message: ToWorker, transfer?: Transferable[]) => {
          if (message.t === 'cancel' && ignoreCancel.has(sourceId)) return;
          real.post(message, transfer);
        },
        onMessage: real.onMessage,
        onFailure: real.onFailure,
        terminate: real.terminate,
      };
    };
    const source = new WorkerSource(fileList(ids), open, factory, { cancelGraceMs, maxRestarts });
    sourceId = track(source);
    ignoreCancel.add(sourceId);
    return sourceId;
  },
  /** Makes a file, opens it with the generated columns typed, and waits until it is ready (or has failed). */
  async openGenerated(spec: GenSpec, options: OpenOptions & SourceOptions = {}) {
    const file = generate(spec);
    const id = harness.open([file.id], { columns: COLUMN_TYPES, ...options });
    const snapshot = await harness.waitFor(id);
    return { id, file, snapshot };
  },
  get(id: string): DataSource {
    const source = sources.get(id);
    if (!source) throw new Error(`no such source: ${id}`);
    return source;
  },
  dispose(id: string) {
    sources.get(id)?.dispose();
    sources.delete(id);
  },
  disposeAll() {
    for (const source of sources.values()) source.dispose();
    sources.clear();
  },

  /** Resolves with the snapshot once the source has one of these statuses. */
  waitFor(id: string, statuses: Array<Snapshot['status']> = ['ready', 'error'], timeoutMs = 60_000): Promise<Snapshot> {
    const source = harness.get(id);
    return new Promise((resolve, reject) => {
      const done = (snapshot: Snapshot) => {
        clearTimeout(timer);
        unsubscribe();
        resolve(snapshot);
      };
      const timer = setTimeout(() => {
        unsubscribe();
        reject(new Error(`still ${source.getSnapshot().status} after ${timeoutMs} ms`));
      }, timeoutMs);
      const unsubscribe = source.subscribe(() => {
        const snapshot = source.getSnapshot();
        if (statuses.includes(snapshot.status)) done(snapshot);
      });
      const now = source.getSnapshot();
      if (statuses.includes(now.status)) done(now);
    });
  },

  /** Waits for the snapshot to change. */
  nextSnapshot(id: string): Promise<Snapshot> {
    const source = harness.get(id);
    return new Promise((resolve) => {
      const unsubscribe = source.subscribe(() => {
        unsubscribe();
        resolve(source.getSnapshot());
      });
    });
  },

  /**
   * How long until there is something to show: the first rows, asked for again each time the revision changes while the
   * file is opening, as the hooks do. Says whether they were the preview or the real thing.
   */
  async firstRows(id: string, limit = 50): Promise<{ ms: number; partial: boolean; rows: number; asks: number }> {
    const start = performance.now();
    const source = harness.get(id);
    for (let asks = 1; ; asks++) {
      const got = await source.getRows({}, { offset: 0, limit });
      if (got.rows.length > 0 || source.getSnapshot().status !== 'opening') {
        return { ms: performance.now() - start, partial: got.partial ?? false, rows: got.rows.length, asks };
      }
      await harness.nextSnapshot(id);
    }
  },

  /**
   * Watches animation frames. Stopping it says how long the longest gap between two frames was, and lists the gaps over
   * 30 ms with when they happened, so a start-up hiccup can be told from work that blocks the page.
   */
  watchFrames(): () => { longestGapMs: number; frames: number; long: Array<[number, number]> } {
    const begin = performance.now();
    let last = begin;
    let longest = 0;
    let frames = 0;
    let running = true;
    const long: Array<[number, number]> = [];
    const tick = (now: number) => {
      if (!running) return;
      const gap = now - last;
      longest = Math.max(longest, gap);
      if (gap > 30) long.push([Math.round(now - begin), Math.round(gap)]);
      last = now;
      frames++;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return () => {
      running = false;
      return { longestGapMs: Math.round(longest), frames, long };
    };
  },

  env: () => ({ userAgent: navigator.userAgent, cores: navigator.hardwareConcurrency }),
  rowFor,
  mix,
  columnTypes: COLUMN_TYPES,
  sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
};

export type Harness = typeof harness;
declare global {
  interface Window {
    harness: Harness;
  }
}
window.harness = harness;
