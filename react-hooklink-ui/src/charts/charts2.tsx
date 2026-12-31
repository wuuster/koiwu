import { useAnnouncer } from '@koiwu/react-hooklink';
import { useChartData, useDataSummary, type ChartResult } from '@koiwu/react-hooklink-data/react';
import { useMemo } from 'react';
import { ChartFrame, RangeControl } from './Frame';
import { groupExact, isDecimal } from './exact';
import { defaultChartLabels, type ChartLabels } from './labels';
import { chooseRange, chosenRange, useLinkedQuery, type Range } from './link';
import type { LinkedProps } from './charts';
import { M, ValueAxis, XAxis, columnOf, exact, headerOf, isDate, useAnchor, valueText } from './parts';
import { clip, formatNumber, formatTime, linePath, linear, niceDomain, timeText } from './scales';

type Hist = Extract<ChartResult, { kind: 'histogram' }>;
type Scatter = Extract<ChartResult, { kind: 'scatter' }>;
type Ohlc = Extract<ChartResult, { kind: 'ohlc' }>;

const words = (labels?: Partial<ChartLabels>): ChartLabels => ({ ...defaultChartLabels, ...labels });

// ---- histogram --------------------------------------------------------------------------------------------------------

export interface HistogramProps extends LinkedProps {
  /** The number or date column to count. */
  column: string;
  /** How many bins, 1 to 500. Default 20. */
  bins?: number;
}

/**
 * How many rows fall in each equal-width bin of a number column. Choosing bins, or typing two values, filters the shared view to that range.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/charts.md
 */
export function Histogram({ data, state, column, bins = 20, ...base }: HistogramProps) {
  const text = words(base.labels);
  const announce = useAnnouncer();
  const spec = useMemo(() => ({ kind: 'histogram' as const, column, bins }), [column, bins]);
  const query = useLinkedQuery(state, [column]);
  const result = useChartData(data, spec, query);
  const raw = result.chart?.kind === 'histogram' ? (result.chart as Hist) : null;
  const h = raw && raw.min !== null && raw.max !== null ? { ...raw, min: raw.min, max: raw.max } : null;
  const col = columnOf(data, column);
  const time = isDate(data, column);
  const range = chosenRange(state, column);
  const total = raw ? raw.counts.reduce((a, b) => a + b, 0) : 0;
  const edge = (v: number) => (time ? formatTime(v, h ? h.max - h.min : 1, true) : formatNumber(v, true));
  // Edges the engine tells apart can be the same number here (whole numbers past 2^53): then the bins are drawn in equal slots and named by the
  // text the engine wrote for each edge, which is exact.
  const slots = !!h && !!raw?.bounds && h.edges.some((v, i) => i > 0 && v <= h.edges[i - 1]!);
  // Whole numbers and decimals of sixteen digits or more are named by the engine's exact text even when their edges are different numbers here:
  // as doubles they are rounded (9,007,199,254,740,993 reads as ...992).
  const long = (t: string | undefined) => (raw?.exact && t !== undefined && t.replace(/\D/g, '').length >= 16 ? t : undefined);
  const exactText = (i: number) => long(raw?.bounds?.[i]);
  // the lowest and highest value of the summary: exact text when the engine gives it and a double would round it
  const extentText = (end: 0 | 1, rounded: number) => long(raw?.extent?.[end]) ?? edge(rounded);
  const label = (i: number) => (slots ? raw!.bounds![i]! : (exactText(i) ?? edge(h!.edges[i]!)));
  const binText = (i: number) => (h ? `${label(i)} to ${label(i + 1)}: ${h.counts[i]!.toLocaleString('en-US')} rows` : '');
  const apply = (r: Range | null) => {
    if (!state) return;
    chooseRange(state, column, r, true);
    announce(r ? text.rangeSet(r.from, r.to) : text.rangeCleared);
  };
  // The text of a bin's edge as a filter reads it: the engine writes it exactly (a bin's count and the rows its filter chooses are then the same
  // rows); only a date column's edges are made here, and they are whole milliseconds.
  const bound = (i: number, end: 'from' | 'to') => raw?.bounds?.[i] ?? valueText(col, raw!.edges[i]!, end);
  // A bin holds its lower edge and not its upper one, except the last bin, which also holds its upper edge unless the engine says it does not.
  const closedLast = raw?.lastClosed !== false;
  const pick = (i: number, additive: boolean) => {
    if (!state || !h) return;
    const last = i === h.counts.length - 1 && closedLast;
    const cur = chosenRange(state, column);
    const from = additive && cur ? cur.from : bound(i, 'from');
    if (last) apply({ from, to: bound(i + 1, 'to') });
    else {
      chooseRange(state, column, { from, to: bound(i + 1, 'from') }, false);
      announce(text.rangeSet(label(i), label(i + 1)));
    }
  };
  return (
    <ChartFrame
      {...base}
      kind="histogram"
      summary={`Histogram of ${headerOf(data, column)}: ${total.toLocaleString('en-US')} rows in ${h?.counts.length ?? 0} bins from ${h ? extentText(0, h.min) : ''} to ${h ? extentText(1, h.max) : ''}.`}
      table={h ? { head: ['From', 'To', 'Rows'], rows: h.counts.map((c, i) => [label(i), label(i + 1), c.toLocaleString('en-US')]) } : null}
      status={{ loading: result.loading, error: result.error, empty: !!h && total === 0, ready: !!h && total > 0 }}
      notes={h && (h.missing > 0 || h.invalid > 0) ? [text.missingValues(h.missing + h.invalid)] : []}
      points={h ? { count: h.counts.length, describe: binText, ...(state ? { select: pick } : {}) } : null}
      controls={state ? <RangeControl column={headerOf(data, column)} value={range} onApply={apply} labels={text} className={base.classNames?.range} /> : undefined}
    >
      {({ width, height, active, hover, select }) => {
        const n = h!.counts.length;
        const top = Math.max(...h!.counts);
        const sy = linear(...niceDomain(0, top, true), height - M.bottom, M.top);
        // The axis runs over the bins, not over the values: when each bin is one value the last bin ends one past the highest value.
        const axisLo = h!.edges[0]!;
        const axisHi = h!.edges[n]!;
        const sx = linear(axisLo, axisHi > axisLo ? axisHi : axisLo + 1, M.left, width - M.right);
        const place = (i: number) => (slots ? M.left + ((width - M.left - M.right) * i) / n : sx(h!.edges[i]!));
        const at = (t: string) => Number(time ? Date.parse(t.length <= 10 ? `${t}T00:00:00Z` : t) : t);
        const lo = range ? at(range.from) : NaN;
        const hi = range ? at(range.to) : NaN;
        // A bin is in the chosen range when it holds a value the range holds: its values are asked for the way choosing a bin asks (from its lower edge, up to
        // but not including its upper, except the last, which holds both), so the bin next to the chosen one is not marked as chosen too.
        const isInside = (i: number) => {
          if (!range) return true;
          if (slots) {
            // the range was made from the engine's text, which tells the edges apart; as numbers they could not be
            const first = raw!.bounds!.indexOf(range.from);
            const end = raw!.bounds!.indexOf(range.to);
            if (first >= 0 && end >= 0) return i >= first && (range.open ? i < end : i <= end);
          }
          const lastBin = i === n - 1 && closedLast;
          const bl = at(bound(i, 'from'));
          const bu = at(bound(i + 1, lastBin ? 'to' : 'from'));
          return Number.isFinite(lo) && (range.open ? bl < hi : bl <= hi) && (lastBin ? bu >= lo : bu > lo);
        };
        return {
          content: (
            <>
              <ValueAxis scale={sy} width={width} />
              {!slots && <XAxis scale={sx} width={width} y={height - M.bottom} time={time} />}
              {h!.counts.map((c, i) => {
                const x0 = place(i);
                const x1 = place(i + 1);
                const inside = isInside(i);
                return (
                  <g key={i} data-active={active === i ? '' : undefined}>
                    <rect data-hl-part="mark" data-s="1" data-dim={inside ? undefined : ''} x={x0 + 0.5} y={sy(c)} width={Math.max(1, x1 - x0 - 1)} height={Math.max(0, height - M.bottom - sy(c))} rx={n > 60 ? 0 : 2} />
                    <rect data-hl-part="hit" x={x0} y={M.top} width={Math.max(1, x1 - x0)} height={height - M.bottom - M.top} fill="transparent" onPointerEnter={() => hover(i)} onPointerLeave={() => hover(null)} onClick={(event) => select(i, event.shiftKey)} />
                  </g>
                );
              })}
            </>
          ),
          tip: active !== null && h!.counts[active] !== undefined ? { x: (place(active) + place(active + 1)) / 2, y: sy(h!.counts[active]!), lines: [`${label(active)} to ${label(active + 1)}`, `${h!.counts[active]!.toLocaleString('en-US')} rows`] } : null,
        };
      }}
    </ChartFrame>
  );
}

// ---- scatter ----------------------------------------------------------------------------------------------------------

export interface ScatterChartProps extends LinkedProps {
  x: string;
  y: string;
  /** Most points drawn, 1 to 10,000. Default 2,000. Past it, an even sample that keeps the extremes is drawn and the chart says so. */
  limit?: number;
}

/**
 * One dot per row, up to a limit; beyond it an even sample (with the extremes of both axes) is drawn and the chart says how many of how many. Choosing a range on x filters the shared view.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/charts.md
 */
export function ScatterChart({ data, state, x, y, limit = 2000, ...base }: ScatterChartProps) {
  const text = words(base.labels);
  const announce = useAnnouncer();
  const spec = useMemo(() => ({ kind: 'scatter' as const, x, y, limit }), [x, y, limit]);
  const query = useLinkedQuery(state, [x]);
  const result = useChartData(data, spec, query);
  const s = result.chart?.kind === 'scatter' ? (result.chart as Scatter) : null;
  const time = isDate(data, x);
  const range = chosenRange(state, x);
  const apply = (r: Range | null) => {
    if (!state) return;
    chooseRange(state, x, r, true);
    announce(r ? text.rangeSet(r.from, r.to) : text.rangeCleared);
  };
  const [anchor, setAnchor] = useAnchor<number>(data, spec, query);
  const sorted = useMemo(() => (s ? [...s.points].sort((a, b) => a[0] - b[0]) : []), [s]);
  const span = sorted.length ? sorted[sorted.length - 1]![0] - sorted[0]![0] : 1;
  const fx = (v: number, full = true) => (time ? formatTime(v, span, full) : formatNumber(v, full));
  const notes = s ? [...(s.sampled ? [text.sampled(s.points.length, s.rows)] : []), ...(s.skipped > 0 ? [text.skippedRows(s.skipped)] : [])] : [];
  return (
    <ChartFrame
      {...base}
      kind="scatter"
      summary={`Scatter chart of ${headerOf(data, y)} against ${headerOf(data, x)}, ${s ? s.points.length.toLocaleString('en-US') : 0} points${s?.sampled ? ` sampled from ${s.rows.toLocaleString('en-US')} rows` : ''}.`}
      table={s ? { head: [headerOf(data, x), headerOf(data, y)], rows: sorted.map(([a, b]) => [fx(a), exact(b)]), total: sorted.length } : null}
      status={{ loading: result.loading, error: result.error, empty: !!s && s.points.length === 0, ready: !!s && s.points.length > 0 }}
      notes={notes}
      points={s ? { count: sorted.length, describe: (i) => `${headerOf(data, x)} ${fx(sorted[i]![0])}, ${headerOf(data, y)} ${exact(sorted[i]![1])}` } : null}
      controls={state ? <RangeControl column={headerOf(data, x)} value={range} onApply={apply} labels={text} className={base.classNames?.range} /> : undefined}
      onPlotClick={
        state && sorted.length
          ? (px, _event, width) => {
              const v = linear(sorted[0]![0], sorted[sorted.length - 1]![0] || 1, M.left, width - M.right).invert(px);
              if (anchor === null) {
                setAnchor(v);
                announce(text.rangeStart(fx(v)));
              } else {
                setAnchor(null);
                apply({ from: valueText(columnOf(data, x), Math.min(anchor, v), 'from'), to: valueText(columnOf(data, x), Math.max(anchor, v), 'to') });
              }
            }
          : undefined
      }
      onPlotMove={(px, hover, width) => {
        if (sorted.length === 0) return;
        const sx = linear(sorted[0]![0], sorted[sorted.length - 1]![0] || 1, M.left, width - M.right);
        const target = sx.invert(px);
        let lo = 0;
        let hi = sorted.length - 1;
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (sorted[mid]![0] < target) lo = mid;
          else hi = mid;
        }
        hover(Math.abs(sorted[lo]![0] - target) <= Math.abs(sorted[hi]![0] - target) ? lo : hi);
      }}
    >
      {({ width, height, active }) => {
                const xs0 = sorted[0]![0];
        const xs1 = sorted[sorted.length - 1]![0];
        const ys = sorted.map((p) => p[1]);
        const [y0, y1] = niceDomain(Math.min(...ys), Math.max(...ys), false);
        const sx = linear(xs0, xs1 > xs0 ? xs1 : xs0 + 1, M.left, width - M.right);
        const sy = linear(y0, y1, height - M.bottom, M.top);
        const ap = active !== null ? sorted[active] : null;
        return {
          content: (
            <>
              <ValueAxis scale={sy} width={width} />
              <XAxis scale={sx} width={width} y={height - M.bottom} time={time} />
              <g data-hl-part="points" data-s="1">
                {sorted.map((p, i) => (
                  <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={sorted.length > 800 ? 2 : 3} />
                ))}
              </g>
              {anchor !== null && <line data-hl-part="anchor" x1={sx(anchor)} x2={sx(anchor)} y1={M.top} y2={height - M.bottom} />}
              {ap && <circle data-hl-part="dot" data-s="1" cx={sx(ap[0])} cy={sy(ap[1])} r="5" />}
            </>
          ),
          tip: ap ? { x: sx(ap[0]), y: sy(ap[1]), lines: [`${headerOf(data, x)}: ${fx(ap[0])}`, `${headerOf(data, y)}: ${exact(ap[1])}`] } : null,
        };
      }}
    </ChartFrame>
  );
}

// ---- candlestick ------------------------------------------------------------------------------------------------------

export interface CandlestickChartProps extends LinkedProps {
  time: string;
  open: string;
  high: string;
  low: string;
  close: string;
  volume?: string;
  /** One candle per `minute`, `hour`, `day`, `week` (from Monday), `month` or `year`. Default `day`. */
  bucket?: 'minute' | 'hour' | 'day' | 'week' | 'month' | 'year';
  /** The time zone whose calendar the buckets follow, such as `America/New_York`. Default `UTC`. */
  timeZone?: string;
}

/**
 * Open, high, low and close for each period. A period with no records is a gap, not a flat candle. Candles are made from records in time order: open is the earliest record's open, close the latest record's close.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/charts.md
 */
export function CandlestickChart({ data, state, time, open, high, low, close, volume, bucket = 'day', timeZone = 'UTC', ...base }: CandlestickChartProps) {
  const text = words(base.labels);
  const announce = useAnnouncer();
  const spec = useMemo(() => ({ kind: 'ohlc' as const, time, open, high, low, close, ...(volume ? { volume } : {}), bucket, timeZone }), [time, open, high, low, close, volume, bucket, timeZone]);
  const query = useLinkedQuery(state, [time]);
  const result = useChartData(data, spec, query);
  const o = result.chart?.kind === 'ohlc' ? (result.chart as Ohlc) : null;
  const range = chosenRange(state, time);
  const [held, setAnchor] = useAnchor<number>(data, spec, query);
  const candles = o?.candles ?? [];
  const anchor = held !== null && held < candles.length ? held : null;
  const span = candles.length ? candles[candles.length - 1]!.start - candles[0]!.start : 1;
  const when = (ms: number) => formatTime(ms, bucket === 'minute' || bucket === 'hour' ? 3600_000 : 86_400_000, true);
  const describe = (i: number) => {
    const c = candles[i]!;
    return `${when(c.start)}: open ${exact(c.open)}, high ${exact(c.high)}, low ${exact(c.low)}, close ${exact(c.close)}${c.volume !== null ? `, volume ${exact(c.volume)}` : ''}, ${c.close >= c.open ? 'up' : 'down'}`;
  };
  const apply = (r: Range | null) => {
    if (!state) return;
    chooseRange(state, time, r, true);
    announce(r ? text.rangeSet(r.from, r.to) : text.rangeCleared);
  };
  const notes = o ? [...(o.invalid > 0 ? [text.invalidRows(o.invalid)] : []), ...(o.missing > 0 ? [text.skippedRows(o.missing)] : [])] : [];
  return (
    <ChartFrame
      {...base}
      kind="candlestick"
      height={base.height ?? 300}
      summary={`Candlestick chart, one candle per ${bucket}${timeZone !== 'UTC' ? ` in ${timeZone}` : ''}, ${candles.length.toLocaleString('en-US')} candles${candles.length ? ` from ${when(candles[0]!.start)} to ${when(candles[candles.length - 1]!.start)}` : ''}.`}
      table={o ? { head: ['Period', 'Open', 'High', 'Low', 'Close', ...(volume ? ['Volume'] : []), 'Records'], rows: candles.map((c) => [when(c.start), exact(c.open), exact(c.high), exact(c.low), exact(c.close), ...(volume ? [exact(c.volume)] : []), String(c.count)]), total: candles.length } : null}
      status={{ loading: result.loading, error: result.error, empty: !!o && candles.length === 0, ready: !!o && candles.length > 0 }}
      notes={notes}
      points={o ? { count: candles.length, describe } : null}
      controls={state ? <RangeControl column={headerOf(data, time)} value={range} onApply={apply} labels={text} className={base.classNames?.range} /> : undefined}
      onPlotClick={
        state && candles.length
          ? (px, _event, width) => {
              const i = Math.min(candles.length - 1, Math.max(0, Math.floor((px - M.left) / ((width - M.right - M.left) / candles.length))));
              if (anchor === null) {
                setAnchor(i);
                announce(text.rangeStart(when(candles[i]!.start)));
              } else {
                const [a, b] = [Math.min(anchor, i), Math.max(anchor, i)];
                setAnchor(null);
                // the instants the engine gives, not the wall-clock labels: in another time zone they are not the same moments
                chooseRange(state, time, { from: timeText(candles[a]!.from), to: timeText(candles[b]!.to) }, false);
                announce(text.rangeSet(when(candles[a]!.start), when(candles[b]!.start)));
              }
            }
          : undefined
      }
      onPlotMove={(px, hover, width) => {
        if (candles.length === 0) return;
        const step = (width - M.left - M.right) / candles.length;
        hover(Math.min(candles.length - 1, Math.max(0, Math.floor((px - M.left) / step))));
      }}
    >
      {({ width, height, active }) => {
                const priceBottom = volume ? height - M.bottom - 56 : height - M.bottom;
        const [y0, y1] = niceDomain(Math.min(...candles.map((c) => c.low)), Math.max(...candles.map((c) => c.high)), false);
        const sy = linear(y0, y1, priceBottom, M.top);
        const step = (width - M.left - M.right) / candles.length;
        const bodyW = Math.max(1, Math.min(18, step * 0.62));
        const topVol = Math.max(0, ...candles.map((c) => c.volume ?? 0));
        const sv = linear(0, topVol || 1, height - M.bottom, height - M.bottom - 48);
        const sx = linear(0, candles.length, M.left, width - M.right);
        const labelEvery = Math.max(1, Math.ceil(candles.length / Math.max(2, Math.floor((width - M.left - M.right) / 90))));
        return {
          content: (
            <>
              <ValueAxis scale={sy} width={width} />
              <line data-hl-part="baseline" x1={M.left} x2={width - M.right} y1={height - M.bottom} y2={height - M.bottom} />
              {candles.map((c, i) => {
                const cx = sx(i + 0.5);
                const up = c.close >= c.open;
                const yTop = sy(Math.max(c.open, c.close));
                const yBottom = sy(Math.min(c.open, c.close));
                return (
                  <g key={c.start} data-hl-part="candle" data-dir={up ? 'up' : 'down'} data-active={active === i ? '' : undefined}>
                    {anchor === i && <rect data-hl-part="range-mark" x={cx - step / 2} y={M.top} width={step} height={height - M.bottom - M.top} />}
                    <line data-hl-part="wick" x1={cx} x2={cx} y1={sy(c.high)} y2={sy(c.low)} />
                    <rect data-hl-part="body" x={cx - bodyW / 2} y={yTop} width={bodyW} height={Math.max(1.5, yBottom - yTop)} />
                    {volume && c.volume !== null && <rect data-hl-part="volume" x={cx - bodyW / 2} y={sv(c.volume)} width={bodyW} height={Math.max(0, height - M.bottom - sv(c.volume))} />}
                    {i % labelEvery === 0 && (
                      <text x={cx} y={height - M.bottom + 18} textAnchor="middle">
                        {formatTime(c.start, span)}
                      </text>
                    )}
                  </g>
                );
              })}
            </>
          ),
          tip: active !== null && candles[active] ? { x: sx(active + 0.5), y: sy(candles[active]!.close), lines: [when(candles[active]!.start), `Open ${exact(candles[active]!.open)}`, `High ${exact(candles[active]!.high)}`, `Low ${exact(candles[active]!.low)}`, `Close ${exact(candles[active]!.close)}`, ...(candles[active]!.volume !== null ? [`Volume ${exact(candles[active]!.volume)}`] : [])] } : null,
        };
      }}
    </ChartFrame>
  );
}

// ---- sparkline and stat card ------------------------------------------------------------------------------------------

export interface SparklineProps extends Omit<LinkedProps, 'labels' | 'classNames'> {
  x: string;
  y: string;
  /** Name for screen readers: "Revenue, last 90 days". */
  label: string;
  /** Width and height in pixels. Default 120 by 28. */
  width?: number;
  height?: number;
  className?: string;
}

/**
 * A tiny line with no axes, for a table cell or a stat card. Its numbers are in its text alternative; it has no table view of its own.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/charts.md
 */
export function Sparkline({ data, state, x, y, label, width = 120, height = 28, className }: SparklineProps) {
  const spec = useMemo(() => ({ kind: 'series' as const, x, y, buckets: Math.max(20, Math.min(200, width)) }), [x, y, width]);
  const result = useChartData(data, spec, useLinkedQuery(state, []));
  const s = result.chart?.kind === 'series' ? result.chart : null;
  const pts = s?.points.filter((p) => p.y !== null) ?? [];
  if (!s || pts.length === 0) return <span data-hl="sparkline" role="img" aria-label={`${label}: ${result.loading ? 'loading' : 'no data'}`} className={className} />;
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y as number);
  const sx = linear(Math.min(...xs), Math.max(...xs) > Math.min(...xs) ? Math.max(...xs) : Math.min(...xs) + 1, 2, width - 2);
  const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
  const sy = linear(lo === hi ? lo - 1 : lo, lo === hi ? hi + 1 : hi, height - 3, 3);
  const last = pts[pts.length - 1]!;
  return (
    <svg data-hl="sparkline" role="img" aria-label={`${label}: from ${exact(pts[0]!.y)} to ${exact(last.y)}, lowest ${exact(lo)}, highest ${exact(hi)}`} width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={className}>
      <path data-hl-part="line" d={linePath(s.points, sx, sy)} fill="none" />
      <circle data-hl-part="dot" cx={sx(last.x)} cy={sy(last.y as number)} r="2.5" />
    </svg>
  );
}

export interface StatCardProps extends Omit<LinkedProps, 'label' | 'height' | 'classNames'> {
  /** The column to summarize. */
  column: string;
  /** What to show: the sum, mean, count, smallest or largest. Default `sum`. */
  fn?: 'sum' | 'mean' | 'count' | 'min' | 'max';
  /** Name above the number. Default: the column's header. */
  title?: string;
  /** Shown after the number ("USD", "ms"). */
  unit?: string;
  /** A date column to draw a sparkline from the same rows. */
  trend?: { x: string };
  /** Writes the number, from its exact decimal text ("1234.50") and the column, for example as money. A count is not passed to it. */
  format?: (value: string, column: string) => string;
}

/**
 * One headline number for the rows the shared view matches, with an optional sparkline. The number is exact, as the engine computes it.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/charts.md
 */
export function StatCard({ data, state, column, fn = 'sum', title, unit, trend, format, ...base }: StatCardProps) {
  const text = words(base.labels);
  const result = useDataSummary(data, column, useLinkedQuery(state, []));
  const stats = result.stats;
  const given = !stats ? null : fn === 'count' ? String(stats.count) : fn === 'min' ? stats.min : fn === 'max' ? stats.max : fn === 'mean' ? stats.mean : stats.sum;
  // a low or high is the cell's own text, which may carry spaces or a plus sign
  const raw = given?.trim().replace(/^\+/, '') ?? null;
  const name = title ?? headerOf(data, column);
  const shown = raw === null ? '–' : format && fn !== 'count' && isDecimal(raw) ? format(raw, column) : groupExact(raw);
  return (
    <figure data-hl="stat-card" aria-busy={result.loading || undefined} className={base.className}>
      <figcaption data-hl-part="title">{name}</figcaption>
      <p data-hl-part="value" aria-label={`${name}: ${shown}${unit ? ` ${unit}` : ''}`}>
        <span>{result.error ? text.error : shown}</span>
        {unit && raw !== null && <span data-hl-part="unit"> {clip(unit, 12)}</span>}
      </p>
      {stats && (stats.missing > 0 || stats.invalid > 0) && <p data-hl-part="note">{text.missingValues(stats.missing + stats.invalid)}</p>}
      {trend && <Sparkline data={data} state={state} x={trend.x} y={column} label={`${name} trend`} width={160} height={32} />}
    </figure>
  );
}
