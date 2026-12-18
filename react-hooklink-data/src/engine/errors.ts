/** What went wrong, in a form that crosses a worker boundary as plain data. */
export type ErrorCode =
  | 'aborted'
  | 'disposed'
  | 'encoding'
  | 'format'
  | 'invalid-edit'
  | 'invalid-query'
  | 'io'
  | 'limit-columns'
  | 'limit-groups'
  | 'limit-depth'
  | 'limit-number'
  | 'limit-record'
  | 'memory'
  | 'not-csv'
  | 'stale'
  | 'unsupported'
  | 'worker-error'
  | 'worker-terminated';

export interface ErrorInfo {
  code: ErrorCode;
  message: string;
  /** The file the problem is in, by name. */
  file?: string;
  /** The record number, counting from 0 in the file. */
  row?: number;
  column?: string;
}

export class DataError extends Error implements ErrorInfo {
  readonly code: ErrorCode;
  readonly file?: string;
  readonly row?: number;
  readonly column?: string;

  constructor(code: ErrorCode, message: string, where: Partial<Pick<ErrorInfo, 'file' | 'row' | 'column'>> = {}) {
    super(message);
    this.name = 'DataError';
    this.code = code;
    if (where.file !== undefined) this.file = where.file;
    if (where.row !== undefined) this.row = where.row;
    if (where.column !== undefined) this.column = where.column;
  }

  toJSON(): ErrorInfo {
    const info: ErrorInfo = { code: this.code, message: this.message };
    if (this.file !== undefined) info.file = this.file;
    if (this.row !== undefined) info.row = this.row;
    if (this.column !== undefined) info.column = this.column;
    return info;
  }
}

/** Work was cancelled on purpose. Not a failure. */
export class AbortError extends DataError {
  constructor() {
    super('aborted', 'aborted');
    this.name = 'AbortError';
  }
}

/** The work would not fit the memory budget. Thrown before anything is allocated. */
export class MemoryBudgetError extends DataError {
  constructor(message: string) {
    super('memory', message);
    this.name = 'MemoryBudgetError';
  }
}

/** The worker stopped, or was stopped, while a request was waiting for it. */
export class WorkerTerminatedError extends DataError {
  constructor(message = 'the worker stopped') {
    super('worker-terminated', message);
    this.name = 'WorkerTerminatedError';
  }
}

export function toErrorInfo(error: unknown): ErrorInfo {
  if (error instanceof DataError) return error.toJSON();
  if (error instanceof Error) return { code: 'worker-error', message: error.message };
  return { code: 'worker-error', message: String(error) };
}

export function fromErrorInfo(info: ErrorInfo): DataError {
  if (info.code === 'aborted') return new AbortError();
  if (info.code === 'memory') return new MemoryBudgetError(info.message);
  if (info.code === 'worker-terminated') return new WorkerTerminatedError(info.message);
  return new DataError(info.code, info.message, info);
}
