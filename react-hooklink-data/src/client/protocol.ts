// What the page and the worker say to each other. Plain data, so it crosses a worker boundary as it is.
import type { ErrorInfo } from '../engine/errors';
import type { ExportOptions, OpenOptions, Query, Snapshot } from '../types';

export type CallMethod = 'getRows' | 'stats' | 'aggregate' | 'chart' | 'edit.apply' | 'edit.undo' | 'edit.redo' | 'setColumnType';

export type ToWorker =
  /** The name is sent beside the blob because not every environment keeps it when a File is copied. */
  | { t: 'open'; files: Array<{ blob: Blob; name: string }>; options: OpenOptions }
  | { t: 'call'; id: number; method: CallMethod; args: unknown[] }
  | { t: 'cancel'; id: number }
  | { t: 'export.start'; id: number; query: Query; options: Omit<ExportOptions, 'signal'> }
  | { t: 'export.pull'; id: number }
  | { t: 'export.cancel'; id: number }
  | { t: 'dispose' };

export type FromWorker =
  | { t: 'snapshot'; snapshot: Snapshot }
  | { t: 'result'; id: number; value: unknown }
  | { t: 'error'; id: number; error: ErrorInfo }
  /** One piece of an export; `bytes: null` means the end. */
  | { t: 'chunk'; id: number; bytes: Uint8Array | null };

/** A way to reach the engine: a Web Worker, a message channel in tests, or anything with the same shape. */
export interface Transport {
  post(message: ToWorker, transfer?: Transferable[]): void;
  onMessage(handler: (message: FromWorker) => void): void;
  /** Called once if the other side dies or breaks (an uncaught error in a worker, a message that cannot be read). */
  onFailure(handler: (error: Error) => void): void;
  terminate(): void;
}

export type TransportFactory = () => Transport;
