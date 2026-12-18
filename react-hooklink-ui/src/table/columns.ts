import type { Column, DataRow } from '@koiwu/react-hooklink-data';
import type { ReactNode } from 'react';

/** What a person has done to the columns. Plain data, so an app can save it and give it back. */
export interface ColumnState {
  /** Keys of the columns that are hidden. */
  hidden?: string[];
  /** Widths in pixels, by key. */
  widths?: Record<string, number>;
  /** Keys of the columns kept at the start while the rest scroll sideways. */
  pinned?: string[];
}

/** What the app says about one column. Everything is optional. */
export interface ColumnConfig {
  /** The heading. Default: the header in the file. */
  header?: string;
  /** Width in pixels when the person has not changed it. */
  width?: number;
  align?: 'start' | 'end' | 'center';
  /** Whether the cells can be edited. Default: what the table says. */
  editable?: boolean;
  /** An extra check on an edit, after the check for the column's type. Return the message to show, or nothing. */
  validate?: (value: string, row: DataRow) => string | undefined;
  /** Shows a cell as something other than its text, such as a formatted amount. Editing still works on the text. */
  render?: (text: string, row: DataRow) => ReactNode;
  sortable?: boolean;
  filterable?: boolean;
  /** Hidden until the person shows it, unless the saved state says otherwise. */
  hidden?: boolean;
  pinned?: boolean;
}

export const DEFAULT_WIDTH = 160;
export const MIN_WIDTH = 64;
export const MAX_WIDTH = 800;
/** Pinned columns beyond this many scroll like the rest. */
export const MAX_PINNED = 6;

export interface ShownColumn {
  column: Column;
  config: ColumnConfig;
  header: string;
  width: number;
  /** Position among the pinned columns, or -1. */
  pin: number;
  align: 'start' | 'end' | 'center';
}

const numeric = new Set(['number', 'integer', 'decimal']);

/** The columns to show, in order: pinned ones first, then the rest in the order of the file. */
export function resolveColumns(columns: Column[], state: ColumnState, configs: Record<string, ColumnConfig> = {}): ShownColumn[] {
  const hidden = new Set(state.hidden ?? columns.filter((c) => configs[c.key]?.hidden).map((c) => c.key));
  const wantPinned = new Set(state.pinned ?? columns.filter((c) => configs[c.key]?.pinned).map((c) => c.key));
  const shown = columns.filter((c) => !hidden.has(c.key));
  const pinned = shown.filter((c) => wantPinned.has(c.key)).slice(0, MAX_PINNED);
  const rest = shown.filter((c) => !pinned.includes(c));
  return [...pinned, ...rest].map((column) => {
    const config = configs[column.key] ?? {};
    const width = state.widths?.[column.key] ?? config.width ?? DEFAULT_WIDTH;
    return {
      column,
      config,
      header: config.header ?? column.header,
      width: Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(width))),
      pin: pinned.indexOf(column),
      align: config.align ?? (numeric.has(column.type) ? 'end' : 'start'),
    };
  });
}

const DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const TRUE_FALSE = new Set(['true', 'false', 'yes', 'no', '1', '0']);

/**
 * Whether text is a fair value for a column of this type: the message to show if it is not. An empty value is
 * always fine (it is a missing value). The engine decides what a value is; this is only so that a person is
 * told at once, before the edit is made, rather than finding a cell marked invalid.
 */
export function checkValue(column: Pick<Column, 'type' | 'scale'>, text: string): string | undefined {
  const value = text.trim();
  if (value === '') return undefined;
  switch (column.type) {
    case 'integer':
      return /^[+-]?\d+$/.test(value) ? undefined : 'Enter a whole number';
    case 'number':
      return Number.isFinite(Number(value)) && !/^[+-]?(inf|nan)/i.test(value) ? undefined : 'Enter a number';
    case 'decimal': {
      const scale = column.scale ?? 2;
      const ok = new RegExp(`^[+-]?\\d+${scale > 0 ? `(\\.\\d{1,${scale}})?` : ''}$`).test(value);
      return ok ? undefined : scale > 0 ? `Enter a number with at most ${scale} decimal places` : 'Enter a whole number';
    }
    case 'boolean':
      return TRUE_FALSE.has(value.toLowerCase()) ? undefined : 'Enter true or false';
    case 'date': {
      const m = DATE.exec(value);
      if (!m) return 'Enter a date like 2026-01-31';
      const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
      const real = new Date(Date.UTC(y, mo - 1, d));
      return real.getUTCFullYear() === y && real.getUTCMonth() === mo - 1 && real.getUTCDate() === d ? undefined : 'That date does not exist';
    }
    default:
      return undefined;
  }
}
