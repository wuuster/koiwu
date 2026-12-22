// The engine itself, to run in the same thread: tests, Node scripts, or a page that cannot use a worker.
// Opening a big file here blocks the page in slices of about 12 ms, so prefer the worker in a browser.
import { Engine } from './engine/engine';
import type { OpenOptions } from './types';

export { Engine } from './engine/engine';
export type { EngineFile } from './engine/engine';
export { DEFAULT_LIMITS } from './engine/limits';
export * from './types';
export { AbortError, DataError, MemoryBudgetError, WorkerTerminatedError } from './engine/errors';

/**
 * Opens files in this thread. Returns at once; follow progress with `subscribe` and `getSnapshot`.
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/testing.md
 */
export function createInlineSource(files: Array<Blob & { name?: string }>, options: OpenOptions = {}): Engine {
  const engine = new Engine(options);
  engine.open(files).catch(() => {}); // the failure is in the snapshot
  return engine;
}
