import { useAnnouncer } from '@koiwu/react-hooklink';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx, type ClassNames } from '../forms/shared';
import { defaultChartLabels, type ChartLabels } from './labels';
import type { Range } from './link';

export type ChartPart = 'root' | 'caption' | 'legend' | 'plot' | 'status' | 'table' | 'toggle' | 'notes' | 'range';

/** What every chart accepts besides its data. */
export interface ChartBaseProps {
  /** The chart's name, shown above it and read aloud: "Orders by city". */
  label: string;
  /** Height in pixels. */
  height?: number;
  labels?: Partial<ChartLabels>;
  /** The name of the chart's data table. Default: the label and ": data". */
  tableLabel?: string;
  className?: string;
  classNames?: ClassNames<ChartPart>;
}

export interface Tip {
  x: number;
  y: number;
  lines: string[];
}

export interface Mark {
  /** Drawn inside the chart's svg. */
  content: ReactNode;
  tip?: Tip | null;
}

export interface FrameContext {
  width: number;
  /** The height of the picture, the one the frame gave its svg: charts draw to this and never to a default of their own. */
  height: number;
  active: number | null;
  hover(index: number | null): void;
  select(index: number, additive: boolean): void;
}

interface FrameProps extends ChartBaseProps {
  kind: string;
  /** The chart in words, for those who do not see it. */
  summary: string;
  /** What the table view shows. Null while there is nothing to show. */
  table: {
    head: string[];
    rows: string[][];
    total?: number;
    /** Makes a row's first cell a button, for the rows that can be chosen. */
    choose?: { can(index: number): boolean; chosen(index: number): boolean | undefined; pick(index: number, additive: boolean): void };
  } | null;
  status: { loading: boolean; error: Error | null; empty: boolean; ready: boolean };
  notes?: string[];
  legend?: Array<{ name: string; series: number }>;
  /** Points the keyboard can visit, and what each says. */
  points: { count: number; describe(index: number): string; select?(index: number, additive: boolean): void } | null;
  controls?: ReactNode;
  children: (context: FrameContext) => Mark;
  /** Called with a click's position in the plot: the chart turns it into a value. */
  onPlotClick?: (x: number, event: { shiftKey: boolean }, width: number) => void;
  /** Called as the pointer moves over the plot (x in svg units), for charts whose points are found by position. */
  onPlotMove?: (x: number, hover: (index: number | null) => void, width: number) => void;
}

const TABLE_LIMIT = 1000;

const named = (words: ChartLabels['viewAsTable'], chart: string) => (typeof words === 'function' ? words(chart) : words);

/** The parts every chart shares: the figure and its name, the text alternative, the table view, the states, the keyboard and the tooltip. */
export function ChartFrame({ kind, label, tableLabel, height = 280, labels, className, classNames, summary, table, status, notes = [], legend, points, controls, children, onPlotClick, onPlotMove }: FrameProps) {
  const words: ChartLabels = { ...defaultChartLabels, ...labels };
  const announce = useAnnouncer();
  const id = useId();
  const [asTable, setAsTable] = useState(false);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const plot = useRef<HTMLDivElement>(null);
  const svg = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const el = plot.current;
    if (!el) return;
    const measure = () => setWidth(Math.max(240, Math.round(el.clientWidth)));
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [asTable, status.ready]);

  const count = points?.count ?? 0;
  const current = active !== null && active < count ? active : null;

  const move = (index: number) => {
    if (!points || count === 0) return;
    const next = Math.min(count - 1, Math.max(0, index));
    setActive(next);
    announce(points.describe(next));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!points) return;
    const at = current ?? -1;
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const key = event.key;
    if (key === (rtl ? 'ArrowLeft' : 'ArrowRight') || key === 'ArrowDown') move(at + 1);
    else if (key === (rtl ? 'ArrowRight' : 'ArrowLeft') || key === 'ArrowUp') move(at < 0 ? 0 : at - 1);
    else if (key === 'Home') move(0);
    else if (key === 'End') move(count - 1);
    else if (key === 'PageDown') move(at + Math.max(1, Math.round(count / 10)));
    else if (key === 'PageUp') move(at - Math.max(1, Math.round(count / 10)));
    else if ((key === 'Enter' || key === ' ') && current !== null && points.select) points.select(current, event.shiftKey);
    else if (key === 'Escape' && current !== null) setActive(null);
    else return;
    event.preventDefault();
  };

  const context: FrameContext = {
    width: width || 600,
    height,
    active: current,
    hover: (index) => setActive(index),
    select: (index, additive) => {
      setActive(index);
      points?.select?.(index, additive);
    },
  };
  const mark = status.ready && !asTable ? children(context) : null;
  const tip = mark?.tip;
  const busy = status.loading;
  const canTable = table !== null && status.ready;

  return (
    <figure data-hl="chart" data-kind={kind} data-busy={busy ? '' : undefined} className={cx(className, classNames?.root)} aria-busy={busy || undefined}>
      <figcaption data-hl-part="caption" className={classNames?.caption}>
        <span data-hl-part="title">{label}</span>
        {canTable && (
          <button type="button" data-hl-part="toggle" className={classNames?.toggle} data-active={asTable ? '' : undefined} onClick={() => setAsTable(!asTable)}>
            {named(asTable ? words.viewAsChart : words.viewAsTable, label)}
          </button>
        )}
      </figcaption>
      {legend && legend.length > 1 && !asTable && (
        <ul data-hl-part="legend" className={classNames?.legend} aria-label={`${label}: legend`}>
          {legend.map((item) => (
            <li key={item.name}>
              <span data-hl-part="swatch" data-s={item.series} aria-hidden="true" />
              {item.name}
            </li>
          ))}
        </ul>
      )}
      <p id={`${id}-summary`} data-hl-part="summary">
        {summary}
      </p>
      {status.error && (
        <p role="alert" data-hl-part="status" data-kind="error" className={classNames?.status}>
          {words.error} {status.error.message}
        </p>
      )}
      {!status.error && busy && !status.ready && (
        <p data-hl-part="status" className={classNames?.status}>
          {words.loading}
        </p>
      )}
      {!status.error && !busy && status.empty && (
        <p data-hl-part="status" className={classNames?.status}>
          {words.empty}
        </p>
      )}
      {asTable && table ? (
        <div data-hl-part="table-wrap" className={classNames?.table} role="region" aria-label={`${label}: table view`} tabIndex={0}>
          <table aria-label={tableLabel ?? `${label}: data`}>
            <thead>
              <tr>
                {table.head.map((h) => (
                  <th key={h} scope="col">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.slice(0, TABLE_LIMIT).map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) =>
                    j > 0 ? (
                      <td key={j}>{cell}</td>
                    ) : (
                      <th key={j} scope="row">
                        {table.choose?.can(i) ? (
                          <button type="button" data-hl-part="choose" aria-pressed={table.choose.chosen(i)} onClick={(event) => table.choose!.pick(i, event.shiftKey || event.ctrlKey || event.metaKey)}>
                            {cell}
                          </button>
                        ) : (
                          cell
                        )}
                      </th>
                    ),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {(table.total ?? table.rows.length) > TABLE_LIMIT && <p data-hl-part="notes">{words.tableLimited(TABLE_LIMIT, table.total ?? table.rows.length)}</p>}
        </div>
      ) : (
        status.ready && (
          <div
            ref={plot}
            data-hl-part="plot"
            className={classNames?.plot}
            role="group"
            aria-roledescription="chart"
            aria-label={label}
            aria-describedby={`${id}-summary`}
            tabIndex={points ? 0 : undefined}
            onKeyDown={onKeyDown}
            onBlur={() => setActive(null)}
          >
            {width > 0 && (
              <svg
                ref={svg}
                width={width}
                height={height}
                viewBox={`0 0 ${width} ${height}`}
                aria-hidden="true"
                focusable="false"
                onPointerMove={
                  onPlotMove
                    ? (event) => {
                        if (event.pointerType === 'touch') return;
                        const box = svg.current!.getBoundingClientRect();
                        onPlotMove(((event.clientX - box.left) / (box.width || 1)) * width, setActive, width);
                      }
                    : undefined
                }
                onPointerLeave={onPlotMove ? () => setActive(null) : undefined}
                onClick={
                  onPlotClick
                    ? (event) => {
                        const box = svg.current!.getBoundingClientRect();
                        onPlotClick(((event.clientX - box.left) / (box.width || 1)) * width, event, width);
                      }
                    : undefined
                }
              >
                {mark?.content}
                {tip && <Tooltip tip={tip} width={width} height={height} />}
              </svg>
            )}
          </div>
        )
      )}
      {points && status.ready && !asTable && (
        <p data-hl-part="hint" id={`${id}-hint`}>
          {words.instructions}
        </p>
      )}
      {notes.length > 0 && (
        <ul data-hl-part="notes" className={classNames?.notes}>
          {notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      )}
      {controls}
    </figure>
  );
}

function Tooltip({ tip, width, height }: { tip: Tip; width: number; height: number }) {
  // a line too long for the chart is cut short, so that the box stays inside it; the table has it in full
  const most = (width - 24) / 6.6;
  const lines = tip.lines.map((l) => (l.length > most ? `${l.slice(0, most - 1)}…` : l));
  const w = Math.max(...lines.map((l) => l.length)) * 6.6 + 16;
  const h = lines.length * 16 + 10;
  const x = Math.min(Math.max(4, tip.x + 10 + w > width ? tip.x - w - 10 : tip.x + 10), Math.max(4, width - w - 4));
  const y = Math.min(Math.max(4, tip.y - h / 2), Math.max(4, height - h - 4));
  return (
    <g data-hl-part="tooltip" transform={`translate(${Math.round(x)} ${Math.round(y)})`} pointerEvents="none">
      <rect width={w} height={h} rx="4" />
      {lines.map((line, i) => (
        <text key={i} x="8" y={18 + i * 16} data-bold={i === 0 ? '' : undefined}>
          {line}
        </text>
      ))}
    </g>
  );
}

/** A way to choose a range of values by typing them, for those who cannot or would rather not drag. */
export function RangeControl({ column, value, onApply, labels, className }: { column: string; value: Range | null; onApply(range: Range | null): void; labels: ChartLabels; className?: string | undefined }) {
  const [draft, setDraft] = useState<Range | null>(null);
  const shown = draft ?? value ?? { from: '', to: '' };
  const ready = shown.from.trim() !== '' && shown.to.trim() !== '';
  return (
    <form
      data-hl-part="range"
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready) return;
        onApply({ from: shown.from.trim(), to: shown.to.trim() });
        setDraft(null);
      }}
    >
      <fieldset>
        <legend>{labels.rangeLegend(column)}</legend>
        <label>
          <span>{labels.rangeFrom}</span>
          <input value={shown.from} onChange={(event) => setDraft({ ...shown, from: event.target.value })} autoComplete="off" />
        </label>
        <label>
          <span>{labels.rangeTo}</span>
          <input value={shown.to} onChange={(event) => setDraft({ ...shown, to: event.target.value })} autoComplete="off" />
        </label>
        <button type="submit" disabled={!ready}>
          {labels.apply}
        </button>
        <button
          type="button"
          disabled={!value && !draft}
          onClick={() => {
            setDraft(null);
            onApply(null);
          }}
        >
          {labels.clear}
        </button>
      </fieldset>
    </form>
  );
}
