/** Defaults for hostile or accidental input. Each can be changed per source. */
export interface Limits {
  /** The longest record, in bytes. */
  maxRecordBytes: number;
  maxColumns: number;
  /** How deeply JSON may nest. */
  maxJsonDepth: number;
  /** Digits in one number. Decimal arithmetic itself stops at 38. */
  maxNumberDigits: number;
  /** Problems kept in detail. All of them are counted. */
  maxStoredIssues: number;
  /** Reading stops when more than half of this many first records are rejected. */
  notCsvSample: number;
}

export const DEFAULT_LIMITS: Readonly<Limits> = Object.freeze({
  maxRecordBytes: 16 * 1024 * 1024,
  maxColumns: 16_384,
  maxJsonDepth: 64,
  maxNumberDigits: 1000,
  maxStoredIssues: 10_000,
  notCsvSample: 10_000,
});

export function resolveLimits(limits?: Partial<Limits>): Limits {
  return { ...DEFAULT_LIMITS, ...limits };
}

/** The most digits an exact decimal may have. */
export const DECIMAL_DIGITS = 38;
