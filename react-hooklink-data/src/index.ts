// The part you load in the page: a data source that runs the engine in a Web Worker, and the types. The engine
// itself is not in this entry (it loads in the worker), so this stays small.
import { DataError } from './engine/errors';
import { WorkerSource, type SourceOptions } from './client/source';
import { createWorkerTransport } from './client/worker-transport';
import type { DataSource, OpenOptions } from './types';

export type * from './types';
export type { SourceOptions } from './client/source';
export type { FromWorker, ToWorker, Transport, TransportFactory } from './client/protocol';
export { AbortError, DataError, MemoryBudgetError, WorkerTerminatedError } from './engine/errors';
export { WorkerSource } from './client/source';
export { createWorkerTransport } from './client/worker-transport';

/**
 * Opens files in a Web Worker. Returns at once; follow progress with `subscribe` and `getSnapshot`.
 * Call `dispose()` when done: it ends the worker and frees its memory.
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/data-engine.md
 */
export function createDataSource(files: File[], options: OpenOptions & SourceOptions = {}): DataSource {
  if (typeof Worker === 'undefined') {
    throw new DataError('unsupported', 'Web Workers are not available here. In Node or a test, import createInlineSource from "@koiwu/react-hooklink-data/engine".');
  }
  const { cancelGraceMs, maxRestarts, ...open } = options;
  return new WorkerSource(files, open, createWorkerTransport, { cancelGraceMs, maxRestarts });
}
