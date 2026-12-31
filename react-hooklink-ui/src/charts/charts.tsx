import { useAnnouncer } from '@koiwu/react-hooklink';
import {
  useChartDataSet,
  useDataGroups,
  type AggregateRow,
  type AggregateSpec,
  type ChartResult,
  type UseDataSource,
  type UseDataViewState,
} from '@koiwu/react-hooklink-data/react';
import { useMemo } from 'react';
import { ChartFrame, RangeControl, type ChartBaseProps } from './Frame';
import { addExact, bare, compareExact, groupExact, isDecimal } from './exact';
import { defaultChartLabels, type ChartLabels } from './labels';
import { chooseRange, chooseValue, chosenRange, chosenValues, useLinkedQuery, type Range } from './link';
import { M, XAxis, ValueAxis, columnOf, exact, headerOf, isDate, slot, useAnchor, valueText } from './parts';
import { areaPath, arcPath, clip, formatNumber, formatTime, linePath, linear, niceDomain, niceTicks } from './scales';

type Series = Extract<ChartResult, { kind: 'series' }>;

export interface LinkedProps extends ChartBaseProps {
  /** The data from `useDataSource`. */
  data: UseDataSource;
  /** A view state shared with the table and other charts (from `useDataViewState`). A chart that has one applies every filter in it except its own, and chooses by changing it. */
  state?: UseDataViewState;
}

const words = (labels?: Partial<ChartLabels>): ChartLabels => ({ ...defaultChartLabels, ...labels });
const failure = (...errors: Array<Error | null | undefined>): Error | null => errors.find((e): e is Error => !!e) ?? null;
const fmtX = (time: boolean, v: number, span: number, full = false) => (time ? formatTime(v, span, full) : formatNumber(v, full));

// ---- bar --------------------------------------------------------------------------------------------------------------

// a mark's 2px edge is the background's colour: narrower than this, nothing would show
const MIN_MARK = 4;

/** How wide each mark is: never too narrow to see. In a stack the wider marks give up what the narrow ones gain, so it still ends at its total. */
// The value, not its length, says whether there is a mark and on which side: beside a huge one, a small value moves no coordinate.
function markWidths(values: number[], lengths: number[], stacked: boolean): number[] {
  const widths = lengths.map((length, i) => (values[i] === 0 ? 0 : Math.max(MIN_MARK, Math.abs(length))));
  for (const side of stacked ? [1, -1] : []) {
    const here = values.map((_, i) => i).filter((i) => Math.sign(values[i]!) === side);
    const gained = here.reduce((sum, i) => sum + widths[i]! - Math.abs(lengths[i]!), 0);
    const spare = here.reduce((sum, i) => sum + widths[i]! - MIN_MARK, 0);
    if (gained > 0 && spare > 0) for (const i of here) widths[i]! -= (Math.min(gained, spare) * (widths[i]! - MIN_MARK)) / spare;
  }
  return widths;
}

export interface BarChartProps extends LinkedProps {
  /** The column whose values are the bars. */
  groupBy: string;
  /** What each bar measures. Default: how many rows. */
  measures?: Array<{ column: string; fn: 'count' | 'sum' | 'mean' | 'min' | 'max'; label?: string }>;
  /** With more than one measure: stack them in one bar (they must add up to something) rather than side by side. */
  stacked?: boolean;
  /** Most bars. Default 20. */
  limit?: number;
  /** `value` (largest first, the default), `key`, or `none` (the order of the file). */
  sort?: 'value' | 'key' | 'none';
  /** Writes a measure's value, from its exact decimal text ("1234.50") and its column, for example as money. Counts are not passed to it. */
  format?: (value: string, column: string) => string;
  /** Called with a bar's value when it is chosen. It also makes the data table's first column buttons that choose. */
  onChoose?: (value: string) => void;
  /** Leave the "Rows" column out of the data table. */
  hideRowCounts?: boolean;
}

interface Group {
  key: string;
  raw: string;
  rows: number;
  /** For drawing: rounded when a value has more digits than a number holds. Null where there is no value. */
  values: Array<number | null>;
  /** For words: the engine's exact text. */
  text: Array<string | null>;
}

const toGroups = (rows: AggregateRow[], sort: 'value' | 'key' | 'none', empty: string): Group[] => {
  const list = rows.map((g) => ({ key: g.key === '' ? empty : g.key, raw: g.key, rows: g.count, values: g.values.map((v) => (v === null ? null : Number(v))), text: g.values.map(bare) }));
  // blank last; numbers as numbers (with their signs), other text with any digits in it counted as numbers
  const byKey = (a: Group, b: Group) =>
    a.raw === b.raw ? 0 : a.raw === '' ? 1 : b.raw === '' ? -1 : isDecimal(a.raw) && isDecimal(b.raw) ? compareExact(a.raw, b.raw) : a.key.localeCompare(b.key, undefined, { numeric: true });
  // largest first, then those with no value, as the engine has them
  if (sort === 'value') list.sort((a, b) => Number(a.text[0] === null) - Number(b.text[0] === null) || compareExact(b.text[0] ?? '0', a.text[0] ?? '0') || byKey(a, b));
  else if (sort === 'key') list.sort(byKey);
  return list;
};

/** The engine says that groups were left out, not how many. */
const notShown = (partial: boolean | undefined, text: ReturnType<typeof words>) => (partial ? [text.partial!] : []);

/**
 * Horizontal bars, one per value of a column, from a count, sum, mean, minimum or maximum. Choosing a bar filters the shared view.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/charts.md
 */
export function BarChart({ data, state, groupBy, measures, stacked = false, limit = 20, sort = 'value', format, onChoose, hideRowCounts = false, ...base }: BarChartProps) {
  const text = words(base.labels);
  const announce = useAnnouncer();
  const list = useMemo(() => measures ?? [{ column: groupBy, fn: 'count' as const }], [measures, groupBy]);
  // the engine chooses which groups the limit keeps: the largest or the first by name, not the first in the file
  const spec = useMemo<AggregateSpec>(() => ({ groupBy, measures: list.map(({ column, fn }) => ({ column, fn })), limit, ...(sort === 'none' ? {} : { order: sort }) }), [groupBy, list, limit, sort]);
  const query = useLinkedQuery(state, [groupBy]);
  const result = useDataGroups(data, spec, query);
  // the engine has put them in order, by the column's type; only a source that cannot is sorted here
  const ordered = data.source?.capabilities.ordered === true;
  const groups = useMemo(() => (result.groups ? toGroups(result.groups, ordered ? 'none' : sort, '(empty)') : []), [result.groups, sort, ordered]);
  const names = list.map((m) => m.label ?? (m.fn === 'count' ? 'Rows' : `${m.fn === 'mean' ? 'Average' : m.fn[0]!.toUpperCase() + m.fn.slice(1)} of ${headerOf(data, m.column)}`));
  const chosen = chosenValues(state, groupBy);
  const rowHeight = stacked || list.length === 1 ? 28 : list.length * 14 + 12;
  const height = M.top + groups.length * rowHeight + 34;
  // stacked, the values above zero add up to the right of it and those below to the left
  // for sizes only: no value takes no room
  const sizes = (g: Group) => g.values.map((v) => v ?? 0);
  const above = (g: Group) => sizes(g).reduce((a, v) => a + Math.max(0, v), 0);
  const below = (g: Group) => sizes(g).reduce((a, v) => a + Math.min(0, v), 0);
  const biggest = Math.max(0, ...groups.map((g) => (stacked ? above(g) : Math.max(...sizes(g)))));
  const smallest = Math.min(0, ...groups.map((g) => (stacked ? below(g) : Math.min(...sizes(g)))));
  const pick = (index: number, additive: boolean) => {
    const g = groups[index];
    if (!g || g.raw === '') return;
    if (state) {
      const next = chooseValue(state, groupBy, g.raw, additive);
      announce(next.length ? text.selected(next.join(', ')) : text.cleared);
    }
    onChoose?.(g.raw);
  };
  const write = (value: string | null, k: number) => (value === null ? '–' : format && list[k]!.fn !== 'count' ? format(value, list[k]!.column) : groupExact(value));
  const describe = (g: Group) => `${g.key}: ${g.text.map((v, k) => `${names[k]} ${v === null ? 'no value' : write(v, k)}`).join(', ')}`;
  // the axis is in the unit of the first measure, when no measure is a count
  const tick = (t: number) => (format && list.every((m) => m.fn !== 'count') && isDecimal(String(t)) ? format(String(t), list[0]!.column) : formatNumber(t));
  const top = groups[0];
  return (
    <ChartFrame
      {...base}
      kind="bar"
      height={height}
      summary={`Bar chart of ${names.join(' and ')} by ${headerOf(data, groupBy)}, ${groups.length} ${groups.length === 1 ? 'bar' : 'bars'}${top ? `. The first is ${describe(top)}` : ''}.`}
      table={result.groups ? { head: [headerOf(data, groupBy), ...names, ...(hideRowCounts ? [] : ['Rows'])], rows: groups.map((g) => [g.key, ...g.text.map(write), ...(hideRowCounts ? [] : [String(g.rows)])]), ...(onChoose ? { choose: { can: (i: number) => groups[i]!.raw !== '', chosen: (i: number) => (state ? chosen.includes(groups[i]!.raw) : undefined), pick } } : {}) } : null}
      status={{ loading: result.loading, error: failure(result.error), empty: !!result.groups && groups.length === 0, ready: !!result.groups && groups.length > 0 }}
      notes={notShown(result.truncated, text)}
      legend={list.length > 1 ? names.map((name, i) => ({ name, series: slot(i) })) : []}
      points={{ count: groups.length, describe: (i) => describe(groups[i]!), ...(state || onChoose ? { select: pick } : {}) }}
    >
      {({ width, active, hover, select }) => {
        const left = Math.min(170, Math.round(width * 0.34));
        const sx = niceDomain(smallest, biggest, true);
        const x = linear(sx[0], sx[1], left, width - M.right);
        return {
          content: (
            <>
              {niceTicks(sx[0], sx[1], 5).map((t) => (
                <g key={t}>
                  <line data-hl-part="grid" x1={x(t)} x2={x(t)} y1={M.top} y2={height - 34} />
                  <text x={x(t)} y={height - 16} textAnchor="middle">
                    {tick(t)}
                  </text>
                </g>
              ))}
              {groups.map((g, i) => {
                const y0 = M.top + i * rowHeight;
                const selected = chosen.includes(g.raw);
                let rightward = x(0);
                let leftward = x(0);
                const values = sizes(g);
                const widths = markWidths(values, values.map((v) => x(v) - x(0)), stacked);
                return (
                  <g key={g.raw + i} data-hl-part="row" data-active={active === i ? '' : undefined} data-selected={selected ? '' : undefined} data-dim={chosen.length > 0 && !selected ? '' : undefined}>
                    <text x={left - 8} y={y0 + rowHeight / 2} dy="0.32em" textAnchor="end">
                      {clip(g.key, Math.max(8, Math.floor(left / 7)))}
                    </text>
                    {values.map((v, k) => {
                      if (g.values[k] === null) return null;
                      const barH = stacked || list.length === 1 ? rowHeight - 8 : 12;
                      const by = stacked || list.length === 1 ? y0 + 4 : y0 + 6 + k * 14;
                      const w = widths[k]!;
                      const x0 = stacked ? (v < 0 ? leftward - w : rightward) : v < 0 ? x(0) - w : x(0);
                      if (stacked && v < 0) leftward -= w;
                      else if (stacked) rightward += w;
                      return <rect key={k} data-hl-part="mark" data-s={slot(stacked || list.length > 1 ? k : 0)} x={x0} y={by} width={w} height={barH} rx="3" />;
                    })}
                    <rect data-hl-part="hit" x={0} y={y0} width={width} height={rowHeight} fill="transparent" onPointerEnter={() => hover(i)} onPointerLeave={() => hover(null)} onClick={(event) => select(i, event.shiftKey || event.ctrlKey || event.metaKey)} />
                  </g>
                );
              })}
            </>
          ),
          tip: active !== null && groups[active] ? { x: x(stacked ? above(groups[active]!) : Math.max(0, ...sizes(groups[active]!))), y: M.top + active * rowHeight + rowHeight / 2, lines: [groups[active]!.key, ...groups[active]!.text.map((v, k) => `${names[k]}: ${write(v, k)}`)] } : null,
        };
      }}
    </ChartFrame>
  );
}

// ---- donut ------------------------------------------------------------------------------------------------------------

export interface DonutChartProps extends LinkedProps {
  groupBy: string;
  /** What a slice measures. Default: how many rows. Must add up to a whole (counts, sums). */
  measure?: { column: string; fn: 'count' | 'sum'; label?: string };
  /** Most slices before the rest are put together as "Other". Default 6. */
  slices?: number;
  /** Writes a sum, from its exact decimal text ("1234.50") and its column, for example as money. Counts are not passed to it. */
  format?: (value: string, column: string) => string;
  /** Called with a slice's value when it is chosen. It also makes the data table's first column buttons that choose. */
  onChoose?: (value: string) => void;
}

/**
 * A ring of shares: the biggest values of a column, and the rest together. Choosing a slice filters the shared view.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/charts.md
 */
export function DonutChart({ data, state, groupBy, measure, slices = 6, format, onChoose, ...base }: DonutChartProps) {
  const text = words(base.labels);
  const announce = useAnnouncer();
  const m = measure ?? { column: groupBy, fn: 'count' as const };
  const spec = useMemo<AggregateSpec>(() => ({ groupBy, measures: [{ column: m.column, fn: m.fn }], limit: 1000, order: 'value' }), [groupBy, m.column, m.fn]);
  const query = useLinkedQuery(state, [groupBy]);
  const result = useDataGroups(data, spec, query);
  const ordered = data.source?.capabilities.ordered === true;
  const all = useMemo(() => (result.groups ? toGroups(result.groups, ordered ? 'none' : 'value', '(empty)').filter((g) => (g.values[0] ?? 0) > 0) : []), [result.groups, ordered]);
  const shown = all.slice(0, Math.max(1, slices - (all.length > slices ? 1 : 0)));
  const rest = all.slice(shown.length);
  const parts: Array<Group & { other?: boolean }> = [...shown, ...(rest.length ? [{ key: text.other, raw: '', rows: rest.reduce((a, g) => a + g.rows, 0), values: [rest.reduce((a, g) => a + (g.values[0] ?? 0), 0)], text: [addExact(rest.map((g) => g.text[0] ?? '0'))], other: true }] : [])];
  const total = parts.reduce((a, g) => a + (g.values[0] ?? 0), 0);
  const totalText = addExact(parts.map((g) => g.text[0] ?? '0'));
  const write = (value: string) => (format && m.fn !== 'count' ? format(value, m.column) : groupExact(value));
  const name = m.label ?? (m.fn === 'count' ? 'Rows' : `Sum of ${headerOf(data, m.column)}`);
  const chosen = chosenValues(state, groupBy);
  // the engine gave only the largest groups: a total or a share of those would pass for that of all of them
  const partial = !!result.truncated;
  const whole = partial ? '–' : write(totalText);
  const share = (g: Group) => (partial ? '–' : total > 0 ? `${((g.values[0]! / total) * 100).toFixed(1)}%` : '0%');
  // the rest of a partial list is only the rest of what the engine gave
  const amount = (g: Group & { other?: boolean }) => (partial && g.other ? '≥ ' : '') + write(g.text[0]!);
  const describe = (g: Group) => `${g.key}: ${amount(g)}, ${share(g)}`;
  const choosable = (index: number) => !!parts[index] && parts[index]!.raw !== '' && !parts[index]!.other;
  const pick = (index: number, additive: boolean) => {
    const g = parts[index];
    if (!g || !choosable(index)) return;
    if (state) {
      const next = chooseValue(state, groupBy, g.raw, additive);
      announce(next.length ? text.selected(next.join(', ')) : text.cleared);
    }
    onChoose?.(g.raw);
  };
  return (
    <ChartFrame
      {...base}
      kind="donut"
      height={base.height ?? 260}
      summary={`Donut chart of ${name} by ${headerOf(data, groupBy)}, ${parts.length} ${parts.length === 1 ? 'slice' : 'slices'}, total ${whole}${parts[0] ? `. Largest: ${describe(parts[0])}` : ''}.`}
      table={result.groups ? { head: [headerOf(data, groupBy), name, 'Share'], rows: parts.map((g) => [g.key, amount(g), share(g)]), ...(onChoose ? { choose: { can: choosable, chosen: (i: number) => (state ? chosen.includes(parts[i]!.raw) : undefined), pick } } : {}) } : null}
      status={{ loading: result.loading, error: failure(result.error), empty: !!result.groups && parts.length === 0, ready: !!result.groups && parts.length > 0 }}
      notes={notShown(partial, text)}
      legend={parts.map((g, i) => ({ name: g.key, series: slot(i) }))}
      points={{ count: parts.length, describe: (i) => describe(parts[i]!), ...(state || onChoose ? { select: pick } : {}) }}
    >
      {({ width, height, active, hover, select }) => {
                const cx0 = width / 2;
        const cy = height / 2;
        const outer = Math.min(width / 2 - 10, height / 2 - 10);
        const inner = outer * 0.6;
        let angle = 0;
        return {
          content: (
            <>
              {parts.map((g, i) => {
                const a0 = angle;
                angle += total > 0 ? ((g.values[0] ?? 0) / total) * Math.PI * 2 : 0;
                const selected = chosen.includes(g.raw);
                return (
                  <path
                    key={g.key}
                    data-hl-part="slice"
                    data-s={slot(i)}
                    data-active={active === i ? '' : undefined}
                    data-selected={selected ? '' : undefined}
                    data-dim={chosen.length > 0 && !selected ? '' : undefined}
                    d={arcPath(cx0, cy, outer, inner, a0, angle)}
                    onPointerEnter={() => hover(i)}
                    onPointerLeave={() => hover(null)}
                    onClick={(event) => select(i, event.shiftKey || event.ctrlKey || event.metaKey)}
                  />
                );
              })}
              <text data-hl-part="center" x={cx0} y={cy} textAnchor="middle" dy="0.1em">
                {partial || (format && m.fn !== 'count') ? whole : formatNumber(total)}
              </text>
              <text data-hl-part="center-note" x={cx0} y={cy + 18} textAnchor="middle">
                {name}
              </text>
            </>
          ),
          tip: active !== null && parts[active] ? { x: cx0 + outer * 0.6, y: cy - outer * 0.6, lines: [parts[active]!.key, `${name}: ${amount(parts[active]!)}`, share(parts[active]!)] } : null,
        };
      }}
    </ChartFrame>
  );
}

// ---- line and area ----------------------------------------------------------------------------------------------------

export interface LineChartProps extends LinkedProps {
  /** The column along the bottom: a date, a time or a number. */
  x: string;
  /** The column or columns drawn as lines (at most eight). */
  y: string | string[];
  /** The number of slices of the x axis kept in full: each keeps its first, last, lowest and highest value. Default 600. */
  buckets?: number;
  /** Fill under each line. */
  area?: boolean;
}

const seriesOf = (charts: ChartResult[] | null): Series[] => (charts ?? []).filter((c): c is Series => c.kind === 'series');

function nearest(points: Series['points'], x: number): number {
  let lo = 0;
  let hi = points.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (points[mid]!.x < x) lo = mid;
    else hi = mid;
  }
  return Math.abs(points[lo]!.x - x) <= Math.abs(points[hi]!.x - x) ? lo : hi;
}

/**
 * Lines over a date, time or number. Big data is reduced in the worker so every spike and dip is kept. Choosing two points on the line, or typing two values, filters the shared view to that range.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/charts.md
 */
export function LineChart({ data, state, x, y, buckets = 600, area = false, ...base }: LineChartProps) {
  const text = words(base.labels);
  const announce = useAnnouncer();
  const ys = useMemo(() => (Array.isArray(y) ? y : [y]).slice(0, 8), [y]);
  const specs = useMemo(() => ys.map((col) => ({ kind: 'series' as const, x, y: col, buckets })), [ys, x, buckets]);
  const query = useLinkedQuery(state, [x]);
  const result = useChartDataSet(data, specs, query);
  const [anchor, setAnchor] = useAnchor<number>(data, specs, query);
  const time = isDate(data, x);
  const column = columnOf(data, x);
  const all = seriesOf(result.charts);
  const first = all[0];
  const rows = all.reduce((a, s) => a + s.rows, 0);
  const range = chosenRange(state, x);
  const parse = (t: string) => (time ? Date.parse(t.length <= 10 ? `${t}T00:00:00Z` : t) : Number(t));
  const dataPoints = all.flatMap((s) => s.points.filter((p) => p.y !== null).map((p) => p.y as number));
  const xs = all.flatMap((s) => (s.points.length ? [s.points[0]!.x, s.points[s.points.length - 1]!.x] : []));
  const span = xs.length ? Math.max(...xs) - Math.min(...xs) : 1;
  const names = ys.map((col) => headerOf(data, col));
  const label = (i: number, series = 0) => {
    const s = all[series];
    const p = s?.points[i];
    if (!s || !p) return '';
    const b = s.buckets[p.bucket]!;
    const where = b.count > 1 ? `${fmtX(time, b.from, span, true)} to ${fmtX(time, b.to, span, true)}, ${b.count.toLocaleString('en-US')} rows` : fmtX(time, p.x, span, true);
    return `${where}: ${names[series]} ${p.y === null ? 'no value' : exact(p.y)}${b.count > 1 ? `, from ${exact(b.min)} to ${exact(b.max)}` : ''}`;
  };
  const apply = (r: Range | null) => {
    if (!state) return;
    chooseRange(state, x, r, true);
    announce(r ? text.rangeSet(r.from, r.to) : text.rangeCleared);
  };
  return (
    <ChartFrame
      {...base}
      kind={area ? 'area' : 'line'}
      summary={`${area ? 'Area' : 'Line'} chart of ${names.join(' and ')} over ${headerOf(data, x)}${first && first.points.length ? `, ${rows.toLocaleString('en-US')} rows drawn as ${first.points.length.toLocaleString('en-US')} points from ${fmtX(time, Math.min(...xs), span, true)} to ${fmtX(time, Math.max(...xs), span, true)}, lowest ${exact(Math.min(...dataPoints))}, highest ${exact(Math.max(...dataPoints))}` : ''}.`}
      table={first ? { head: [headerOf(data, x), ...names, 'Rows in this point'], rows: first.points.map((p, i) => [fmtX(time, p.x, span, true), ...all.map((s) => exact(s.points[i]?.y ?? null)), String(first.buckets[p.bucket]!.count)]), total: first.points.length } : null}
      status={{ loading: result.loading, error: failure(result.error), empty: !!result.charts && dataPoints.length === 0, ready: !!result.charts && dataPoints.length > 0 }}
      notes={all.some((s) => s.skipped > 0) ? [text.skippedRows(Math.max(...all.map((s) => s.skipped)))] : []}
      legend={names.map((name, i) => ({ name, series: slot(i) }))}
      points={first ? { count: first.points.length, describe: (i) => label(i) } : null}
      controls={state ? <RangeControl column={headerOf(data, x)} value={range} onApply={apply} labels={text} className={base.classNames?.range} /> : undefined}
      onPlotClick={
        state && first
          ? (px, _event, width) => {
              const lo = Math.min(...xs);
              const hi = Math.max(...xs);
              const v = linear(lo, hi > lo ? hi : lo + 1, M.left, width - M.right).invert(px);
              if (anchor === null) {
                setAnchor(v);
                announce(text.rangeStart(fmtX(time, v, span, true)));
              } else {
                setAnchor(null);
                apply({ from: valueText(column, Math.min(anchor, v), 'from'), to: valueText(column, Math.max(anchor, v), 'to') });
              }
            }
          : undefined
      }
      onPlotMove={(px, hover, width) => {
        if (!first || first.points.length === 0) return;
        const lo = Math.min(...xs);
        const hi = Math.max(...xs);
        hover(nearest(first.points, linear(lo, hi > lo ? hi : lo + 1, M.left, width - M.right).invert(px)));
      }}
    >
      {({ width, height, active }) => {
                const lo = Math.min(...xs);
        const hi = Math.max(...xs);
        const [y0, y1] = niceDomain(Math.min(...dataPoints), Math.max(...dataPoints), area);
        const sx = linear(lo, hi > lo ? hi : lo + 1, M.left, width - M.right);
        const sy = linear(y0, y1, height - M.bottom, M.top);
        const ap = active !== null && first ? first.points[active] : null;
        const lowT = range ? parse(range.from) : NaN;
        const highT = range ? parse(range.to) : NaN;
        return {
          content: (
            <>
              <ValueAxis scale={sy} width={width} />
              <XAxis scale={sx} width={width} y={height - M.bottom} time={time} />
              {range && Number.isFinite(lowT) && <rect data-hl-part="range-mark" x={sx(Math.max(lo, lowT))} y={M.top} width={Math.max(2, sx(Math.min(hi, highT)) - sx(Math.max(lo, lowT)))} height={height - M.bottom - M.top} />}
              {all.map((s, k) => (
                <g key={k} data-s={slot(k)}>
                  {area && <path data-hl-part="area" d={areaPath(s.points, sx, sy, sy(Math.max(y0, Math.min(0, y1))))} />}
                  <path data-hl-part="line" d={linePath(s.points, sx, sy)} fill="none" />
                  {s.points.length === 1 && s.points[0]!.y !== null && <circle data-hl-part="dot" cx={sx(s.points[0]!.x)} cy={sy(s.points[0]!.y)} r="3.5" />}
                </g>
              ))}
              {anchor !== null && <line data-hl-part="anchor" x1={sx(anchor)} x2={sx(anchor)} y1={M.top} y2={height - M.bottom} />}
              {ap && <line data-hl-part="crosshair" x1={sx(ap.x)} x2={sx(ap.x)} y1={M.top} y2={height - M.bottom} />}
              {ap && all.map((s, k) => {
                const p = s.points[nearest(s.points, ap.x)];
                return p && p.y !== null ? <circle key={k} data-hl-part="dot" data-s={slot(k)} cx={sx(p.x)} cy={sy(p.y)} r="4" /> : null;
              })}
            </>
          ),
          tip: ap ? { x: sx(ap.x), y: M.top + 30, lines: [fmtX(time, ap.x, span, true), ...all.map((s, k) => { const p = s.points[nearest(s.points, ap.x)]; return `${names[k]}: ${p && p.y !== null ? exact(p.y) : 'no value'}`; })] } : null,
        };
      }}
    </ChartFrame>
  );
}

/**
 * `LineChart` with the area under each line filled.
 *
 * @see node_modules/@koiwu/react-hooklink-ui/docs/charts.md
 */
export function AreaChart(props: Omit<LineChartProps, 'area'>) {
  return <LineChart {...props} area />;
}
