import type { Column } from '@koiwu/react-hooklink-data';
import type { UseDataSource } from '@koiwu/react-hooklink-data/react';
import { useState } from 'react';
import { formatNumber, formatTime, niceTicks, timeTicks, type Scale } from './scales';
import { timeText } from './scales';

export const M = { top: 12, right: 16, bottom: 30, left: 52 };

export const columnOf = (data: UseDataSource, key: string): Column | undefined => data.snapshot.columns.find((c) => c.key === key);
export const headerOf = (data: UseDataSource, key: string): string => columnOf(data, key)?.header ?? key;
/**
 * The first click of a two-click range. It is forgotten when the chart's data changes (another source, a new revision, another
 * spec or query), so it cannot point at a candle or a point that is no longer there.
 */
export function useAnchor<T>(data: UseDataSource, spec: unknown, query: unknown): [T | null, (value: T | null) => void] {
  const scope = `${data.snapshot.revision}|${JSON.stringify([spec, query])}`;
  const [held, setHeld] = useState<{ scope: string; source: unknown; value: T } | null>(null);
  const live = held !== null && held.scope === scope && held.source === data.source;
  // Forgotten, not hidden: it would otherwise come back when the question or the file changes back.
  if (held !== null && !live) setHeld(null);
  return [live ? held.value : null, (value) => setHeld(value === null ? null : { scope, source: data.source, value })];
}

export const isDate = (data: UseDataSource, key: string): boolean => columnOf(data, key)?.type === 'date';

/**
 * An x value as the text a filter on its column reads. Whole-number and decimal columns round inward, so a range keeps only what is
 * inside it; but a value that is already one of the column's values (a point that was clicked) is itself, however large it is: the
 * product of a value and a power of ten is off by a few units in the last place, which is not a reason to round past a row.
 */
export function valueText(column: Column | undefined, v: number, end: 'from' | 'to'): string {
  const type = column?.type;
  if (type === 'date') return timeText(Math.round(v));
  if (type === 'integer') return String(Math.abs(v - Math.round(v)) <= Math.abs(v) * 4.5e-16 + 1e-9 ? Math.round(v) : end === 'from' ? Math.ceil(v) : Math.floor(v));
  if (type === 'decimal') {
    const scale = column?.scale ?? 2;
    const f = 10 ** scale;
    const scaled = v * f;
    const near = Math.round(scaled);
    const units = Math.abs(scaled - near) <= Math.abs(scaled) * 4.5e-16 + 1e-9 ? near : end === 'from' ? Math.ceil(scaled) : Math.floor(scaled);
    return (units / f).toFixed(scale);
  }
  // twelve digits are easy to read; if they would leave the value itself out of the range, all of them are written
  const short = Number(v.toPrecision(12));
  return String(end === 'from' ? (short <= v ? short : v) : short >= v ? short : v);
}

/** Gridlines and labels for a vertical axis of values. */
export function ValueAxis({ scale, width, format = (v: number) => formatNumber(v), ticks }: { scale: Scale; width: number; format?: (v: number) => string; ticks?: number[] }) {
  const list = ticks ?? niceTicks(scale.domain[0], scale.domain[1], 5);
  return (
    <g data-hl-part="axis">
      {list.map((t) => (
        <g key={t}>
          <line data-hl-part="grid" x1={M.left} x2={width - M.right} y1={scale(t)} y2={scale(t)} />
          <text x={M.left - 8} y={scale(t)} dy="0.32em" textAnchor="end">
            {format(t)}
          </text>
        </g>
      ))}
    </g>
  );
}

/** Labels along the bottom for numbers or times. */
export function XAxis({ scale, width, y, time }: { scale: Scale; width: number; y: number; time: boolean }) {
  const [lo, hi] = scale.domain;
  const ticks = time ? timeTicks(lo, hi, Math.max(2, Math.floor(width / 110))) : niceTicks(lo, hi, Math.max(2, Math.floor(width / 90)));
  return (
    <g data-hl-part="axis">
      <line data-hl-part="baseline" x1={M.left} x2={width - M.right} y1={y} y2={y} />
      {ticks.map((t) => (
        <g key={t}>
          <line data-hl-part="tick" x1={scale(t)} x2={scale(t)} y1={y} y2={y + 4} />
          <text x={scale(t)} y={y + 18} textAnchor="middle">
            {time ? formatTime(t, hi - lo) : formatNumber(t)}
          </text>
        </g>
      ))}
    </g>
  );
}

/** The slot of the palette for the nth series: the first eight differ, and none repeats. */
export const slot = (series: number): number => (series % 8) + 1;

export const exact = (v: number | null | undefined): string => (v === null || v === undefined ? '–' : formatNumber(v, true));
