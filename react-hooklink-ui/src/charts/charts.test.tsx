/// <reference types="node" />
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createInlineSource } from '@koiwu/react-hooklink-data/engine';
import { useDataSource, useDataViewState, type UseDataSource } from '@koiwu/react-hooklink-data/react';
import { File as NodeFile } from 'node:buffer';
import { useMemo, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AreaChart, BarChart, CandlestickChart, DonutChart, Histogram, LineChart, ScatterChart, Sparkline, StatCard } from './index';
import { chooseRange, chooseValue, chosenRange, chosenValues } from './link';

function csv(rows: number) {
  const out = ['ts,city,amount,open,high,low,close,volume'];
  for (let i = 0; i < rows; i++) {
    const base = 100 + (i % 9);
    out.push(`${new Date(Date.UTC(2026, 0, 1) + i * 6 * 3_600_000).toISOString()},${['Oslo', 'Lima', 'Pune', ''][i % 4]},${(((i * 37) % 1000) / 10).toFixed(1)},${base},${base + 3},${base - 3},${base + 1},${10 + (i % 5)}`);
  }
  return out.join('\n') + '\n';
}

const columns = { ts: 'date', amount: 'number', open: 'number', high: 'number', low: 'number', close: 'number', volume: 'integer' } as const;

function Harness({ rows = 80, children, empty }: { rows?: number; empty?: boolean; children: (data: UseDataSource, state: ReturnType<typeof useDataViewState>) => ReactNode }) {
  const files = useMemo(() => (empty ? [] : [new NodeFile([csv(rows)], 'd.csv') as unknown as File]), [rows, empty]);
  const data = useDataSource(files, { create: createInlineSource, columns: { ...columns } });
  const state = useDataViewState({ pageSize: 10 });
  Object.assign(window, { st: state });
  return <>{children(data, state)}</>;
}
const stateNow = () => (window as unknown as { st: ReturnType<typeof useDataViewState> }).st;
const live = () => [...document.querySelectorAll('[data-hooklink-live]')].map((e) => e.textContent).join(' | ');
const plotOf = (name: string) => screen.findByRole('group', { name });

describe('bar and donut', () => {
  it('draw one bar per value, choose by click and keyboard, and keep their own choice visible', async () => {
    render(<Harness>{(data, state) => <><BarChart data={data} state={state} label="By city" groupBy="city" /><DonutChart data={data} state={state} label="Share" groupBy="city" slices={2} /></>}</Harness>);
    const plot = await plotOf('By city');
    await waitFor(() => expect(plot.querySelectorAll('[data-hl-part="row"]')).toHaveLength(4));
    fireEvent.click(plot.querySelectorAll('[data-hl-part="hit"]')[0]!);
    await waitFor(() => expect(stateNow().filters).toHaveLength(1));
    expect(plot.querySelectorAll('[data-selected]')).toHaveLength(1);
    expect(plot.querySelectorAll('[data-hl-part="row"]')).toHaveLength(4);
    fireEvent.click(plot.querySelectorAll('[data-hl-part="hit"]')[0]!);
    await waitFor(() => expect(stateNow().filters).toHaveLength(0));
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    expect(live()).toMatch(/: Rows/);
    fireEvent.keyDown(plot, { key: 'Enter' });
    await waitFor(() => expect(stateNow().filters).toHaveLength(1));
    fireEvent.keyDown(plot, { key: 'Enter', shiftKey: true });
    for (const key of ['End', 'Home', 'PageDown', 'PageUp', 'ArrowUp', 'ArrowLeft', 'Escape']) fireEvent.keyDown(plot, { key });
    fireEvent.keyDown(plot, { key: 'x' });
    // The donut puts the smaller values together.
    const donut = await plotOf('Share');
    await waitFor(() => expect(donut.querySelectorAll('[data-hl-part="slice"]').length).toBeGreaterThan(0));
    fireEvent.pointerEnter(donut.querySelectorAll('[data-hl-part="slice"]')[0]!);
    fireEvent.click(donut.querySelectorAll('[data-hl-part="slice"]')[0]!, { ctrlKey: true });
  });

  it('stacked and side-by-side measures, key order, a legend, and the table view', async () => {
    render(<Harness>{(data) => <><BarChart data={data} label="Stack" groupBy="city" measures={[{ column: 'amount', fn: 'sum' }, { column: 'volume', fn: 'mean', label: 'Avg vol' }]} stacked sort="key" /><BarChart data={data} label="Side" groupBy="city" measures={[{ column: 'amount', fn: 'max' }, { column: 'volume', fn: 'min' }]} sort="none" limit={2} /></>}</Harness>);
    await plotOf('Stack');
    const fig = screen.getAllByRole('figure')[0]!;
    expect(within(fig).getAllByRole('listitem').map((l) => l.textContent)).toEqual(['Sum of amount', 'Avg vol']);
    fireEvent.click(within(fig).getByRole('button', { name: /^View .+ as table$/ }));
    const table = within(fig).getByRole('table', { name: 'Stack: data' });
    expect(within(table).getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['Lima', 'Oslo', 'Pune', '(empty)']);
    fireEvent.click(within(fig).getByRole('button', { name: /^View .+ as chart$/ }));
    await plotOf('Side');
    expect(screen.getAllByText(/Other groups are not shown/)).toHaveLength(1);
  });

  it('say so when there is nothing to draw, and when a column cannot be drawn', async () => {
    render(<Harness rows={0}>{(data) => <><DonutChart data={data} label="None" groupBy="city" /><LineChart data={data} label="Nothing" x="ts" y="amount" /></>}</Harness>);
    await waitFor(() => expect(screen.getAllByText('There is nothing to chart.')).toHaveLength(2));
    expect(screen.queryByRole('button', { name: /^View .+ as table$/ })).toBeNull();
  });
});

describe('line, area and histogram', () => {
  it('draw lines with a gap, say what each point stands for, and choose a range two ways', async () => {
    render(<Harness rows={400}>{(data, state) => <><LineChart data={data} state={state} label="Line" x="ts" y="amount" buckets={50} /><AreaChart data={data} label="Area" x="ts" y={['open', 'close']} /></>}</Harness>);
    const plot = await plotOf('Line');
    await waitFor(() => expect(plot.querySelector('[data-hl-part="line"]')).toBeTruthy());
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    expect(live()).toMatch(/rows: amount/);
    const svg = plot.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 280, right: 240, bottom: 280, x: 0, y: 0, toJSON() {} }) as DOMRect;
    fireEvent.pointerMove(svg, { clientX: 100, clientY: 50, pointerType: 'mouse' });
    fireEvent.pointerMove(svg, { clientX: 100, clientY: 50, pointerType: 'touch' });
    expect(plot.querySelector('[data-hl-part="crosshair"]')).toBeTruthy();
    fireEvent.pointerLeave(svg);
    fireEvent.click(svg, { clientX: 80 });
    expect(live()).toContain('Range starts');
    fireEvent.click(svg, { clientX: 160 });
    await waitFor(() => expect(stateNow().filters).toHaveLength(1));
    expect(chosenRange(stateNow(), 'ts')).not.toBeNull();
    await waitFor(() => expect(plot.querySelector('[data-hl-part="range-mark"]')).toBeTruthy());
    // The typed range replaces it, and Clear removes it.
    fireEvent.change(screen.getAllByLabelText('From')[0]!, { target: { value: '2026-01-10' } });
    fireEvent.change(screen.getAllByLabelText('To')[0]!, { target: { value: '2026-01-20' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Apply' })[0]!);
    await waitFor(() => expect(chosenRange(stateNow(), 'ts')).toEqual({ from: '2026-01-10', to: '2026-01-20' }));
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear' })[0]!);
    await waitFor(() => expect(stateNow().filters).toHaveLength(0));
    const area = await plotOf('Area');
    expect(area.querySelector('[data-hl-part="area"]')).toBeTruthy();
    expect(screen.getAllByText(/rows drawn as/, { selector: 'p' })[0]!.textContent).toContain('lowest');
  });

  it('a histogram counts into bins, and a bin or a range filters', async () => {
    render(<Harness>{(data, state) => <Histogram data={data} state={state} label="Hist" column="amount" bins={10} />}</Harness>);
    const plot = await plotOf('Hist');
    await waitFor(() => expect(plot.querySelectorAll('[data-hl-part="mark"]')).toHaveLength(10));
    fireEvent.click(plot.querySelectorAll('[data-hl-part="hit"]')[2]!);
    await waitFor(() => expect(stateNow().filters.map((f) => f.op)).toEqual(['gte', 'lt'])); // a bin holds its lower edge, not its upper
    fireEvent.click(plot.querySelectorAll('[data-hl-part="hit"]')[9]!, { shiftKey: true });
    await waitFor(() => expect(chosenRange(stateNow(), 'amount')).not.toBeNull());
    fireEvent.pointerEnter(plot.querySelectorAll('[data-hl-part="hit"]')[1]!);
    expect(plot.querySelector('[data-hl-part="tooltip"]')).toBeTruthy();
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    fireEvent.keyDown(plot, { key: 'Enter' });
    expect(live()).toContain('Showing');
  });
});

describe('scatter, candlesticks, sparkline and stat card', () => {
  it('a scatter says when it shows a sample, and a candle chart reads in words and by two clicks', async () => {
    render(<Harness rows={300}>{(data, state) => <><ScatterChart data={data} state={state} label="Scatter" x="open" y="close" limit={100} /><CandlestickChart data={data} state={state} label="Candles" time="ts" open="open" high="high" low="low" close="close" volume="volume" bucket="week" timeZone="America/New_York" /></>}</Harness>);
    const scatter = await plotOf('Scatter');
    await waitFor(() => expect(scatter.querySelectorAll('[data-hl-part="points"] circle').length).toBeGreaterThan(0));
    expect(scatter.querySelectorAll('[data-hl-part="points"] circle').length).toBeLessThanOrEqual(100);
    expect(screen.getByText(/Showing \d+ of 300 points/)).toBeTruthy();
    const svg = scatter.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 280, right: 240, bottom: 280, x: 0, y: 0, toJSON() {} }) as DOMRect;
    fireEvent.pointerMove(svg, { clientX: 120, pointerType: 'mouse' });
    fireEvent.click(svg, { clientX: 70 });
    fireEvent.click(svg, { clientX: 150 });
    await waitFor(() => expect(chosenRange(stateNow(), 'open')).not.toBeNull());
    fireEvent.click(screen.getAllByRole('button', { name: 'Clear' })[0]!);
    await waitFor(() => expect(stateNow().filters).toHaveLength(0));
    const candles = await plotOf('Candles');
    fireEvent.keyDown(candles, { key: 'ArrowRight' });
    expect(live()).toMatch(/open \d+, high \d+, low \d+, close/);
    await waitFor(() => expect(candles.querySelector('svg')).toBeTruthy());
    const cs = candles.querySelector('svg')!;
    cs.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 300, right: 240, bottom: 300, x: 0, y: 0, toJSON() {} }) as DOMRect;
    fireEvent.pointerMove(cs, { clientX: 100, pointerType: 'mouse' });
    fireEvent.click(cs, { clientX: 70 });
    expect(candles.querySelector('[data-hl-part="range-mark"]')).toBeTruthy();
    fireEvent.click(cs, { clientX: 150 });
    await waitFor(() => expect(chosenRange(stateNow(), 'ts')).not.toBeNull());
    expect(candles.querySelectorAll('[data-hl-part="candle"]').length).toBeGreaterThan(0);
  });

  it('a sparkline and a stat card give exact numbers in text', async () => {
    render(<Harness>{(data, state) => <><StatCard data={data} state={state} column="amount" fn="mean" title="Average" unit="USD" trend={{ x: 'ts' }} /><StatCard data={data} column="volume" fn="max" /><StatCard data={data} column="volume" fn="min" /><StatCard data={data} column="volume" fn="count" /><Sparkline data={data} x="ts" y="amount" label="Trend" /></>}</Harness>);
    await waitFor(() => expect(screen.getByLabelText(/^Average: \d/)).toBeTruthy());
    await waitFor(() => expect(screen.getAllByRole('img', { name: /^Trend: from/ }).length).toBeGreaterThan(0));
    expect(screen.getAllByText('14').length).toBeGreaterThan(0);
  });

  it('tell the screen reader when the data cannot be drawn', async () => {
    render(<Harness>{(data) => <><LineChart data={data} label="Bad" x="ts" y="city" /><Sparkline data={data} x="ts" y="city" label="Empty" /></>}</Harness>);
    // the live region is there before its message is, so wait for the message itself
    await waitFor(() => expect(screen.getAllByRole('alert').some((alert) => alert.textContent?.includes('could not be drawn'))).toBe(true));
    expect(screen.getByRole('img', { name: /^Empty: / })).toBeTruthy();
  });
});

describe('more ways to choose', () => {
  it('whole-number bins choose whole numbers, and right to left swaps the arrows', async () => {
    document.documentElement.dir = 'rtl';
    render(<Harness>{(data, state) => <><Histogram data={data} state={state} label="Volume" column="volume" bins={5} /><Histogram data={data} label="Ts" column="ts" bins={4} /></>}</Harness>);
    const plot = await plotOf('Volume');
    await waitFor(() => expect(plot.querySelectorAll('[data-hl-part="hit"]').length).toBeGreaterThan(0));
    fireEvent.click(plot.querySelectorAll('[data-hl-part="hit"]')[1]!);
    await waitFor(() => expect(chosenRange(stateNow(), 'volume')).not.toBeNull());
    expect(Number.isInteger(Number(chosenRange(stateNow(), 'volume')!.from))).toBe(true);
    fireEvent.keyDown(plot, { key: 'ArrowLeft' });
    fireEvent.keyDown(plot, { key: 'ArrowRight' });
    fireEvent.blur(plot);
    const dates = await plotOf('Ts');
    await waitFor(() => expect(dates.querySelector('svg')).toBeTruthy());
    document.documentElement.dir = '';
  });
  it('a typed range needs both ends', async () => {
    render(<Harness>{(data, state) => <Histogram data={data} state={state} label="H" column="amount" />}</Harness>);
    await plotOf('H');
    const apply = screen.getByRole('button', { name: 'Apply' });
    expect((apply as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '5' } });
    expect((apply as HTMLButtonElement).disabled).toBe(true);
    fireEvent.submit(apply.closest('form')!);
    expect(stateNow().filters).toHaveLength(0);
  });
});

describe('keyboard on the rest', () => {
  it('a scatter, a donut and a candle chart read out their points, and resize follows the page', async () => {
    const observed: unknown[] = [];
    class FakeObserver {
      constructor(public callback: () => void) {}
      observe(el: Element) {
        observed.push(el);
      }
      disconnect() {}
    }
    (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = FakeObserver;
    const view = render(<Harness>{(data, state) => <><ScatterChart data={data} state={state} label="S" x="open" y="close" /><DonutChart data={data} state={state} label="D" groupBy="city" /><CandlestickChart data={data} state={state} label="C" time="ts" open="open" high="high" low="low" close="close" /></>}</Harness>);
    const s = await plotOf('S');
    fireEvent.keyDown(s, { key: 'ArrowRight' });
    expect(live()).toMatch(/open \d+, close \d+/);
    const d = await plotOf('D');
    fireEvent.keyDown(d, { key: 'ArrowRight' });
    fireEvent.keyDown(d, { key: 'Enter' });
    await waitFor(() => expect(stateNow().filters).toHaveLength(1));
    const c = await plotOf('C');
    await waitFor(() => expect(c.querySelector('svg')).toBeTruthy());
    fireEvent.change(screen.getAllByLabelText('From')[1]!, { target: { value: '2026-01-05' } });
    fireEvent.change(screen.getAllByLabelText('To')[1]!, { target: { value: '2026-01-10' } });
    fireEvent.click(screen.getAllByRole('button', { name: 'Apply' })[1]!);
    await waitFor(() => expect(chosenRange(stateNow(), 'ts')).not.toBeNull());
    fireEvent.pointerLeave(d.querySelector('[data-hl-part="slice"]')!);
    expect(observed.length).toBeGreaterThan(0);
    view.unmount();
    delete (globalThis as unknown as { ResizeObserver?: unknown }).ResizeObserver;
  });
});

describe('gaps and bad values', () => {
  it('rows without a value are named, not drawn as zero', async () => {
    function Gappy() {
      const files = useMemo(() => [new NodeFile(['ts,amount,open,high,low,close\n2026-01-01,1,5,6,4,5\n2026-01-02,,5,3,4,5\n2026-01-03,x,5,6,4,5\n2026-01-04,3,5,6,4,5\n'], 'g.csv') as unknown as File], []);
      const data = useDataSource(files, { create: createInlineSource, columns: { ts: 'date', amount: 'number', open: 'number', high: 'number', low: 'number', close: 'number' } });
      return (
        <>
          <StatCard data={data} column="amount" />
          <LineChart data={data} label="Gappy" x="ts" y="amount" />
          <Histogram data={data} label="GH" column="amount" />
          <CandlestickChart data={data} label="GC" time="ts" open="open" high="high" low="low" close="close" />
        </>
      );
    }
    render(<Gappy />);
    await waitFor(() => expect(screen.getAllByText(/no value|left out|not drawn/).length).toBeGreaterThan(1));
    expect(screen.getAllByText(/high is below the low/).length).toBe(1);
  });
});

describe('linking helpers', () => {
  it('choose values and ranges in a shared view', async () => {
    function Probe() {
      Object.assign(window, { st: useDataViewState({}) });
      return null;
    }
    render(<Probe />);
    const state = new Proxy({} as ReturnType<typeof useDataViewState>, { get: (_, key) => (stateNow() as never)[key] });
    act(() => void chooseValue(state, 'city', 'Oslo', false));
    expect(chosenValues(state, 'city')).toEqual(['Oslo']);
    act(() => void chooseValue(state, 'city', 'Lima', true));
    expect(chosenValues(state, 'city')).toEqual(['Oslo', 'Lima']);
    act(() => void chooseValue(state, 'city', 'Oslo', true));
    expect(chosenValues(state, 'city')).toEqual(['Lima']);
    act(() => chooseRange(state, 'n', { from: '1', to: '5' }, false));
    expect(chosenRange(state, 'n')).toEqual({ from: '1', to: '5', open: true }); // lt: the end is not in the range
    act(() => chooseRange(state, 'n', null));
    expect(chosenRange(state, 'n')).toBeNull();
    expect(chosenValues(undefined, 'x')).toEqual([]);
  });
});


function Custom({ text, columns: cols, children }: { text: string; columns: Record<string, unknown>; children: (data: UseDataSource, state: ReturnType<typeof useDataViewState>) => ReactNode }) {
  const files = useMemo(() => [new NodeFile([text], 'd.csv') as unknown as File], [text]);
  const data = useDataSource(files, { create: createInlineSource, columns: cols as never });
  const state = useDataViewState({ pageSize: 10 });
  Object.assign(window, { st: state, dt: data });
  return <>{children(data, state)}</>;
}
const matching = async () => {
  const data = (window as unknown as { dt: UseDataSource }).dt;
  return (await data.source!.getRows({ filters: stateNow().filters }, { offset: 0, limit: 1 })).total;
};

describe('review findings', () => {
  it('HL-87: choosing a bin selects the rows that bin counted, for whole numbers and for numbers on an edge', async () => {
    // volume is 10 to 14, sixteen rows each. Four bins are one value wide: 10, 11, 12 and the last, which holds 13 and 14.
    const first = render(<Custom text={csv(80)} columns={{ ...columns }}>{(data, state) => <Histogram data={data} state={state} label="Whole" column="volume" bins={4} />}</Custom>);
    const plot = await plotOf('Whole');
    await waitFor(() => expect(plot.querySelectorAll('[data-hl-part="hit"]')).toHaveLength(4));
    const counts = [16, 16, 16, 32];
    for (const [i, expected] of counts.entries()) {
      fireEvent.click(plot.querySelectorAll('[data-hl-part="hit"]')[i]!);
      await waitFor(async () => expect(await matching()).toBe(expected));
      // only the bin that was chosen is marked as chosen, not the one beside it
      await waitFor(() => expect([...plot.querySelectorAll('[data-hl-part="mark"]')].map((m) => !m.hasAttribute('data-dim'))).toEqual(counts.map((_, k) => k === i)));
    }
    first.unmount();
    // five bins for five values: a bin for each, every one half-open, so the last is `10 <= v < 15` and holds 14
    const each = render(<Custom text={csv(80)} columns={{ ...columns }}>{(data, state) => <Histogram data={data} state={state} label="Each" column="volume" bins={5} />}</Custom>);
    const every = await plotOf('Each');
    await waitFor(() => expect(every.querySelectorAll('[data-hl-part="hit"]')).toHaveLength(5));
    fireEvent.click(every.querySelectorAll('[data-hl-part="hit"]')[4]!);
    await waitFor(async () => expect(await matching()).toBe(16));
    expect(stateNow().filters.map((f) => `${f.op} ${f.value}`)).toEqual(['gte 14', 'lt 15']);
    each.unmount();
    // 0 to 10, two bins: [0, 5) holds 5 rows and [5, 10] holds 6; the value 5 belongs to the second
    render(<Custom text={'v\n' + Array.from({ length: 11 }, (_, i) => i).join('\n') + '\n'} columns={{ v: 'number' }}>{(data, state) => <Histogram data={data} state={state} label="Edge" column="v" bins={2} />}</Custom>);
    const edge = await plotOf('Edge');
    await waitFor(() => expect(edge.querySelectorAll('[data-hl-part="hit"]')).toHaveLength(2));
    fireEvent.click(edge.querySelectorAll('[data-hl-part="hit"]')[0]!);
    await waitFor(async () => expect(await matching()).toBe(5));
    fireEvent.click(edge.querySelectorAll('[data-hl-part="hit"]')[1]!);
    await waitFor(async () => expect(await matching()).toBe(6));
  });

  it('HL-105: every bar is inside the plot, also when each bin is one value, and for one value only', async () => {
    const inside = (plot: HTMLElement) => {
      const svg = plot.querySelector('svg') ?? plot.closest('svg');
      const width = Number(svg!.getAttribute('width'));
      const bars = [...plot.querySelectorAll('[data-hl-part="mark"]')].map((m) => [Number(m.getAttribute('x')), Number(m.getAttribute('width'))] as const);
      expect(bars.length).toBeGreaterThan(0);
      for (const [x, w] of bars) {
        expect(x).toBeGreaterThanOrEqual(52 - 0.01);
        expect(x + w).toBeLessThanOrEqual(width - 16 + 0.01);
      }
    };
    // volume is five whole numbers and there are twenty bins: each value has its own bin, and the last bin ends one past the highest value
    const each = render(<Custom text={csv(80)} columns={{ ...columns }}>{(data, state) => <Histogram data={data} state={state} label="Whole" column="volume" bins={20} />}</Custom>);
    await waitFor(() => expect(screen.getByRole('group', { name: 'Whole' }).querySelectorAll('[data-hl-part="mark"]')).toHaveLength(5));
    inside(screen.getByRole('group', { name: 'Whole' }));
    each.unmount();
    const spread = render(<Custom text={csv(80)} columns={{ ...columns }}>{(data, state) => <Histogram data={data} state={state} label="Spread" column="amount" bins={10} />}</Custom>);
    await waitFor(() => expect(screen.getByRole('group', { name: 'Spread' }).querySelectorAll('[data-hl-part="mark"]').length).toBeGreaterThan(0));
    inside(screen.getByRole('group', { name: 'Spread' }));
    spread.unmount();
    render(<Custom text={'v\n7\n7\n7\n'} columns={{ v: 'integer' }}>{(data, state) => <Histogram data={data} state={state} label="One" column="v" bins={5} />}</Custom>);
    await waitFor(() => expect(screen.getByRole('group', { name: 'One' }).querySelectorAll('[data-hl-part="mark"]')).toHaveLength(1));
    inside(screen.getByRole('group', { name: 'One' }));
  });

  it('HL-105 (sweep): with the default size, nothing is drawn below the bottom or to the right of its picture', async () => {
    render(
      <Harness rows={200}>
        {(data, state) => (
          <>
            <BarChart data={data} state={state} label="Bars" groupBy="city" />
            <DonutChart data={data} state={state} label="Donut" groupBy="city" />
            <LineChart data={data} state={state} label="Line" x="ts" y="amount" />
            <AreaChart data={data} state={state} label="Area" x="ts" y="amount" />
            <Histogram data={data} state={state} label="Hist" column="amount" />
            <ScatterChart data={data} state={state} label="Scatter" x="open" y="close" />
            <CandlestickChart data={data} state={state} label="Candles" time="ts" open="open" high="high" low="low" close="close" volume="volume" bucket="day" />
            <CandlestickChart data={data} state={state} label="Plain" time="ts" open="open" high="high" low="low" close="close" bucket="week" />
          </>
        )}
      </Harness>,
    );
    for (const name of ['Bars', 'Donut', 'Line', 'Area', 'Hist', 'Scatter', 'Candles', 'Plain']) {
      const plot = await plotOf(name);
      await waitFor(() => expect(plot.querySelector('svg [data-hl-part]')).toBeTruthy());
      const svg = plot.querySelector('svg')!;
      const [, , w, h] = svg.getAttribute('viewBox')!.split(' ').map(Number) as [number, number, number, number];
      const num = (e: Element, a: string) => Number(e.getAttribute(a));
      for (const e of svg.querySelectorAll('rect, line, text, circle')) {
        if (e.closest('[data-hl-part="hit"]') || e.getAttribute('data-hl-part') === 'hit') continue;
        const bottom = e.tagName === 'rect' ? num(e, 'y') + num(e, 'height') : e.tagName === 'line' ? Math.max(num(e, 'y1'), num(e, 'y2')) : e.tagName === 'circle' ? num(e, 'cy') + num(e, 'r') : num(e, 'y');
        const right = e.tagName === 'rect' ? num(e, 'x') + num(e, 'width') : e.tagName === 'line' ? Math.max(num(e, 'x1'), num(e, 'x2')) : e.tagName === 'circle' ? num(e, 'cx') + num(e, 'r') : num(e, 'x');
        if (Number.isNaN(bottom) || Number.isNaN(right)) continue;
        expect(bottom, `${name}: a ${e.tagName} (${e.getAttribute('data-hl-part') ?? e.textContent}) ends at ${bottom} in a picture ${h} tall`).toBeLessThanOrEqual(h + 0.01);
        expect(right, `${name}: a ${e.tagName} ends at ${right} in a picture ${w} wide`).toBeLessThanOrEqual(w + 0.01);
      }
    }
  });

  it('HL-104 (UI): bins whose edges are the same number to a double are still seven bars, named and chosen by their exact text', async () => {
    const values = Array.from({ length: 7 }, (_, i) => String(9007199254740993n + BigInt(i)));
    render(<Custom text={`v\n${[...values, values[2], values[2]].join('\n')}\n`} columns={{ v: 'integer' }}>{(data, state) => <Histogram data={data} state={state} label="Big" column="v" bins={20} />}</Custom>);
    const big = () => screen.getByRole('group', { name: 'Big' });
    await waitFor(() => expect(big().querySelectorAll('[data-hl-part="mark"]')).toHaveLength(7));
    const xs = [...big().querySelectorAll('[data-hl-part="mark"]')].map((m) => Number(m.getAttribute('x')));
    for (let i = 1; i < xs.length; i++) expect(xs[i]!, `bar ${i} is to the right of bar ${i - 1}`).toBeGreaterThan(xs[i - 1]!);
    const widths = [...big().querySelectorAll('[data-hl-part="mark"]')].map((m) => Number(m.getAttribute('width')));
    expect(Math.min(...widths)).toBeGreaterThan(3);
    // the exact text names each bin, and choosing the third selects the three rows of 9007199254740995
    fireEvent.click(screen.getByRole('button', { name: /^View .+ as table$/ }));
    const table = await screen.findByRole('table', { name: 'Big: data' });
    expect([...within(table).getAllByRole('row')[3]!.querySelectorAll('th, td')].map((c) => c.textContent)).toEqual([values[2], values[3], '3']);
    fireEvent.click(screen.getByRole('button', { name: /^View .+ as chart$/ }));
    await waitFor(() => expect(big().querySelectorAll('[data-hl-part="hit"]')).toHaveLength(7));
    fireEvent.click(big().querySelectorAll('[data-hl-part="hit"]')[2]!);
    await waitFor(async () => expect(await matching()).toBe(3));
    await waitFor(() => expect(big().querySelectorAll('[data-hl-part="mark"]:not([data-dim])')).toHaveLength(1));
  });

  it('HL-120: bins with different edges that a double still rounds are named by their exact text, not by the rounded number', async () => {
    const base = 9007199254740993n;
    const values = [0n, 7n, 14n, 21n, 28n, 35n, 40n].map((d) => String(base + d));
    render(<Custom text={`v\n${values.join('\n')}\n`} columns={{ v: 'integer' }}>{(data, state) => <Histogram data={data} state={state} label="Wide" column="v" bins={4} />}</Custom>);
    await waitFor(() => expect(screen.getByRole('group', { name: 'Wide' }).querySelectorAll('[data-hl-part="mark"]').length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: /^View .+ as table$/ }));
    const table = await screen.findByRole('table', { name: 'Wide: data' });
    const cells = [...within(table).getAllByRole('row')].slice(1).flatMap((r) => [...r.querySelectorAll('td, th')].slice(0, 2).map((c) => c.textContent ?? ''));
    // no cell is written with the separators of a rounded double, and the first edge is the lowest value as it was written
    expect(cells.every((c) => !c.includes(','))).toBe(true);
    expect(cells[0]).toBe(values[0]);
    expect(cells.every((c) => /^\d{16}$/.test(c))).toBe(true);
  });

  it('HL-129: the written summary of a histogram names its lowest and highest value exactly', async () => {
    const values = ['9007199254740993', '9007199254741013', '9007199254741033'];
    render(<Custom text={`v\n${values.join('\n')}\n`} columns={{ v: 'integer' }}>{(data, state) => <Histogram data={data} state={state} label="Sum" column="v" bins={4} />}</Custom>);
    await waitFor(() => expect(screen.getByRole('group', { name: 'Sum' }).querySelectorAll('[data-hl-part="mark"]').length).toBeGreaterThan(0));
    const text = document.body.textContent ?? '';
    expect(text).toContain('from 9007199254740993 to 9007199254741033.');
  });

  it('HL-99: decimal bins pick the rows they counted, on edges that floating point would get wrong', async () => {
    const hundredths = 'v\n' + Array.from({ length: 101 }, (_, i) => (i / 100).toFixed(2)).join('\n') + '\n';
    render(<Custom text={hundredths} columns={{ v: { type: 'decimal', scale: 2 } }}>{(data, state) => <Histogram data={data} state={state} label="Money" column="v" bins={10} />}</Custom>);
    const plot = await plotOf('Money');
    await waitFor(() => expect(plot.querySelectorAll('[data-hl-part="hit"]')).toHaveLength(10));
    const counts = [10, 10, 10, 10, 10, 10, 10, 10, 10, 11];
    for (const [i, expected] of counts.entries()) {
      fireEvent.click(plot.querySelectorAll('[data-hl-part="hit"]')[i]!);
      await waitFor(async () => expect(await matching()).toBe(expected));
    }
    fireEvent.click(plot.querySelectorAll('[data-hl-part="hit"]')[3]!);
    await waitFor(() => expect(stateNow().filters.map((f) => `${f.op} ${f.value}`)).toEqual(['gte 0.30', 'lt 0.40']));
  });

  const hours = (from: string, days: number) => {
    const out = ['ts,open,high,low,close'];
    for (let h = 0; h < days * 24; h++) out.push(`${new Date(Date.parse(from) + h * 3_600_000).toISOString()},1,2,0,1`);
    return out.join('\n') + '\n';
  };
  const click = (candles: HTMLElement, x: number) => {
    const svg = candles.querySelector('svg')!;
    svg.getBoundingClientRect = () => ({ left: 0, top: 0, width: 240, height: 300, right: 240, bottom: 300, x: 0, y: 0, toJSON() {} }) as DOMRect;
    fireEvent.click(svg, { clientX: x });
  };

  it('HL-90: a range chosen on candles in another time zone is the real instants, not the wall-clock labels', async () => {
    // 2026-03-07 05:00Z to 2026-03-10 05:00Z: three New York days, the second of them (the 8th) 23 hours long
    render(<Custom text={hours('2026-03-07T05:00:00Z', 3)} columns={{ ts: 'date', open: 'number', high: 'number', low: 'number', close: 'number' }}>{(data, state) => <CandlestickChart data={data} state={state} label="NY" time="ts" open="open" high="high" low="low" close="close" bucket="day" timeZone="America/New_York" />}</Custom>);
    const candles = await plotOf('NY');
    await waitFor(() => expect(candles.querySelector('svg')).toBeTruthy());
    click(candles, 70); // the 7th
    click(candles, 100); // the 8th (four candles; the last holds the one record after the 9th ends)
    await waitFor(() => expect(chosenRange(stateNow(), 'ts')).not.toBeNull());
    expect(chosenRange(stateNow(), 'ts')).toEqual({ from: '2026-03-07T05:00:00Z', to: '2026-03-09T04:00:00Z', open: true });
  });

  it('HL-92: the first click of a range is forgotten when the data it was made on changes', async () => {
    render(<Harness rows={200}>{(data, state) => <CandlestickChart data={data} state={state} label="C" time="ts" open="open" high="high" low="low" close="close" volume="volume" bucket="day" />}</Harness>);
    const candles = await plotOf('C');
    await waitFor(() => expect(candles.querySelector('svg')).toBeTruthy());
    click(candles, 150);
    expect(candles.querySelector('[data-hl-part="range-mark"]')).toBeTruthy();
    act(() => stateNow().setFilters([{ column: 'volume', op: 'gte', value: '13' }]));
    await waitFor(() => expect(candles.querySelector('[data-hl-part="range-mark"]')).toBeNull());
    click(candles, 150); // starts a range again, it does not finish the old one
    expect(chosenRange(stateNow(), 'ts')).toBeNull();
  });
});

describe('exact values in text', () => {
  const money = (value: string, column: string) => `${column}: $${value}`;
  function Money({ children }: { children: (data: UseDataSource) => ReactNode }) {
    const files = useMemo(() => [new NodeFile(['city,amount\nOslo,999999999999999.98\nLima,0.01\nPune,1234567.50\n'], 'm.csv') as unknown as File], []);
    const data = useDataSource(files, { create: createInlineSource, columns: { amount: 'decimal' } });
    return <>{children(data)}</>;
  }
  const sum = [{ column: 'amount', fn: 'sum' as const }];
  const rowsOf = async (name: string) => {
    const figure = (await screen.findByRole('group', { name })).closest('figure')!;
    await waitFor(() => expect(within(figure).getByRole('button', { name: /^View .+ as table$/ })).toBeTruthy());
    fireEvent.click(within(figure).getByRole('button', { name: /^View .+ as table$/ }));
    return { figure, rows: within(figure).getAllByRole('row').slice(1).map((r) => [...r.children].map((c) => c.textContent)) };
  };

  it('a stat card, a bar chart and a donut write every digit', async () => {
    render(<Money>{(data) => <><StatCard data={data} column="amount" /><BarChart data={data} label="Bars" groupBy="city" measures={sum} /><DonutChart data={data} label="Ring" groupBy="city" measure={sum[0]!} /></>}</Money>);
    // the three rows add up past what a number can hold to the cent
    await waitFor(() => expect(screen.getByLabelText('amount: 1,000,000,001,234,567.49')).toBeTruthy());
    const bars = await rowsOf('Bars');
    expect(bars.figure.textContent).toContain('The first is Oslo: Sum of amount 999,999,999,999,999.98');
    expect(bars.rows).toEqual([['Oslo', '999,999,999,999,999.98', '1'], ['Pune', '1,234,567.5', '1'], ['Lima', '0.01', '1']]);
    const ring = await rowsOf('Ring');
    expect(ring.rows.map((r) => r[1])).toEqual(['999,999,999,999,999.98', '1,234,567.5', '0.01']);
    expect(ring.figure.textContent).toContain('total 1,000,000,001,234,567.49');
  });

  it('format gets the exact text and the column, and leaves counts alone', async () => {
    render(<Money>{(data) => <><StatCard data={data} column="amount" format={money} /><BarChart data={data} label="Bars" groupBy="city" measures={sum} format={money} /><BarChart data={data} label="Counts" groupBy="city" format={money} /><DonutChart data={data} label="Ring" groupBy="city" measure={sum[0]!} format={money} /></>}</Money>);
    await waitFor(() => expect(screen.getByLabelText('amount: amount: $1000000001234567.49')).toBeTruthy());
    const bars = await rowsOf('Bars');
    expect(bars.rows[0]).toEqual(['Oslo', 'amount: $999999999999999.98', '1']);
    const counts = await rowsOf('Counts');
    expect(counts.rows[0]![1]).toBe('1');
    const ring = await rowsOf('Ring');
    expect(ring.rows[0]![1]).toBe('amount: $999999999999999.98');
    expect(ring.figure.textContent).toContain('total amount: $1000000001234567.49');
  });
});

describe('signed and tiny bars', () => {
  function Signed({ children }: { children: (data: UseDataSource) => ReactNode }) {
    const files = useMemo(() => [new NodeFile(['m,gain,loss,fee\nJan,10,-30,-10\nFeb,40,-20,0\nMar,1000000,0,-1\n'], 's.csv') as unknown as File], []);
    const data = useDataSource(files, { create: createInlineSource, columns: { gain: 'integer', loss: 'integer', fee: 'integer' } });
    return <>{children(data)}</>;
  }
  const measures = (['gain', 'loss', 'fee'] as const).map((column) => ({ column, fn: 'sum' as const }));
  const marks = async (name: string) => {
    const plot = await plotOf(name);
    await waitFor(() => expect(plot.querySelectorAll('[data-hl-part="row"]')).toHaveLength(3));
    return [...plot.querySelectorAll('[data-hl-part="row"]')].map((row) =>
      [...row.querySelectorAll('[data-hl-part="mark"]')].map((m) => ({ from: Number(m.getAttribute('x')), width: Number(m.getAttribute('width')) })));
  };

  it('stacked: gains run right from zero and losses left, one after another', async () => {
    render(<Signed>{(data) => <BarChart data={data} label="Stack" groupBy="m" measures={measures} stacked sort="none" />}</Signed>);
    const [jan, feb] = await marks('Stack');
    const zero = jan![0]!.from;
    expect(jan![1]!.from + jan![1]!.width).toBeCloseTo(zero);
    expect(jan![2]!.from + jan![2]!.width).toBeCloseTo(jan![1]!.from);
    expect(feb![0]!.from).toBeCloseTo(zero);
    expect(feb![1]!.from + feb![1]!.width).toBeCloseTo(zero);
    // every mark is inside the plot
    for (const mark of [...jan!, ...feb!]) expect(mark.from).toBeGreaterThanOrEqual(0);
  });

  it('a value far below the largest still shows', async () => {
    render(<Signed>{(data) => <><BarChart data={data} label="Stack" groupBy="m" measures={measures} stacked sort="none" /><BarChart data={data} label="Side" groupBy="m" measures={measures} sort="none" /></>}</Signed>);
    for (const name of ['Stack', 'Side']) {
      const [, , mar] = await marks(name);
      // the marks have a 2px edge in the background's colour, so anything under 3px is hidden
      expect(mar![2]!.width).toBeGreaterThanOrEqual(4);
      expect(mar![1]!.width).toBe(0);
    }
  });
});

describe('the data table of a chart, fitted to an app', () => {
  it('takes a name, drops the row counts, and lets a category be chosen from it', async () => {
    const onChoose = vi.fn();
    render(<Harness>{(data, state) => <><BarChart data={data} state={state} label="By city" groupBy="city" tableLabel="Cities" hideRowCounts onChoose={onChoose} /><DonutChart data={data} label="Share" groupBy="city" tableLabel="Shares" onChoose={onChoose} /></>}</Harness>);
    await plotOf('By city');
    const figures = () => screen.getAllByRole('figure');
    await waitFor(() => expect(within(figures()[0]!).getByRole('button', { name: /^View .+ as table$/ })).toBeTruthy());
    fireEvent.click(within(figures()[0]!).getByRole('button', { name: /^View .+ as table$/ }));
    const table = screen.getByRole('table', { name: 'Cities' });
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['city', 'Rows']);
    // the group without a name cannot be chosen
    expect(within(table).queryByRole('button', { name: '(empty)' })).toBeNull();
    const oslo = within(table).getByRole('button', { name: 'Oslo' });
    fireEvent.click(oslo);
    expect(onChoose).toHaveBeenLastCalledWith('Oslo');
    await waitFor(() => expect(stateNow().filters).toEqual([expect.objectContaining({ column: 'city', value: 'Oslo' })]));
    expect(within(screen.getByRole('table', { name: 'Cities' })).getByRole('button', { name: 'Oslo' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(within(figures()[1]!).getByRole('button', { name: /^View .+ as table$/ }));
    fireEvent.click(within(screen.getByRole('table', { name: 'Shares' })).getByRole('button', { name: 'Lima' }));
    expect(onChoose).toHaveBeenLastCalledWith('Lima');
  });

  it('has no buttons and keeps its row counts unless asked', async () => {
    render(<Harness>{(data, state) => <BarChart data={data} state={state} label="By city" groupBy="city" measures={[{ column: 'amount', fn: 'sum' }]} />}</Harness>);
    await plotOf('By city');
    await waitFor(() => expect(screen.getByRole('button', { name: /^View .+ as table$/ })).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /^View .+ as table$/ }));
    const table = screen.getByRole('table', { name: 'By city: data' });
    expect(within(table).queryAllByRole('button')).toHaveLength(0);
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['city', 'Sum of amount', 'Rows']);
  });
});

describe('the order of groups sorted by key', () => {
  function Numbers({ ordered, children }: { ordered: boolean; children: (data: UseDataSource) => ReactNode }) {
    const files = useMemo(() => [new NodeFile(['week,n\n10,1\n-2,1\n,1\n1,1\n-10,1\n'], 'w.csv') as unknown as File], []);
    const data = useDataSource(files, { create: createInlineSource, columns: { week: 'integer' } });
    // a source written before `ordered` answers without it, and the chart sorts for itself
    const source = ordered || !data.source ? data.source : Object.assign(data.source, { capabilities: { ...data.source.capabilities, ordered: false } });
    return <>{children({ ...data, source })}</>;
  }

  it.each([true, false])('puts numbers in number order and the blank one last (ordered source: %s)', async (ordered) => {
    render(<Numbers ordered={ordered}>{(data) => <BarChart data={data} label="Weeks" groupBy="week" sort="key" />}</Numbers>);
    fireEvent.click(await screen.findByRole('button', { name: 'View Weeks as table' }));
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'Weeks: data' })).getAllByRole('rowheader').map((h) => h.textContent)).toEqual(['-10', '-2', '1', '10', '(empty)']));
  });
});

describe('stacked bars stay inside the plot', () => {
  const names = ['a', 'b', 'c', 'd'];
  function Uneven({ sign, children }: { sign: '' | '-'; children: (data: UseDataSource) => ReactNode }) {
    const files = useMemo(() => [new NodeFile([`m,${names.join(',')}\nJan,${sign}999997,${sign}1,${sign}1,${sign}1\n`], 'u.csv') as unknown as File], [sign]);
    const data = useDataSource(files, { create: createInlineSource, columns: { a: 'integer', b: 'integer', c: 'integer', d: 'integer' } });
    return <>{children(data)}</>;
  }
  const measures = names.map((column) => ({ column, fn: 'sum' as const }));

  it.each(['', '-'] as const)('when one value dwarfs the others (%s)', async (sign) => {
    render(<Uneven sign={sign}>{(data) => <BarChart data={data} label="Stack" groupBy="m" measures={measures} stacked />}</Uneven>);
    const plot = await plotOf('Stack');
    await waitFor(() => expect(plot.querySelectorAll('[data-hl-part="mark"]')).toHaveLength(4));
    const marks = [...plot.querySelectorAll('[data-hl-part="mark"]')].map((m) => ({ from: Number(m.getAttribute('x')), width: Number(m.getAttribute('width')) }));
    const lines = [...plot.querySelectorAll('[data-hl-part="grid"]')].map((l) => Number(l.getAttribute('x1')));
    for (const mark of marks) {
      expect(mark.width).toBeGreaterThanOrEqual(4);
      expect(mark.from).toBeGreaterThanOrEqual(Math.min(...lines) - 0.01);
      expect(mark.from + mark.width).toBeLessThanOrEqual(Math.max(...lines) + 0.01);
    }
  });
});

describe('a stat card count', () => {
  it('is not handed to format', async () => {
    render(<Harness rows={4}>{(data) => <StatCard data={data} column="amount" fn="count" title="Orders" format={(v) => `$${v}`} />}</Harness>);
    await waitFor(() => expect(screen.getByLabelText('Orders: 4')).toBeTruthy());
  });
});

describe('a bar too small to move a coordinate', () => {
  const names = ['big', 't1', 't2', 't3', 't4', 't5', 't6'];
  function Vast({ sign, children }: { sign: '' | '-'; children: (data: UseDataSource) => ReactNode }) {
    const files = useMemo(() => [new NodeFile([`m,${names.join(',')}\nJan,999999999999999.98,${sign}0.01,${sign}0.02,${sign}0.03,${sign}0.01,${sign}0.02,${sign}0.03\n`], 'v.csv') as unknown as File], [sign]);
    const data = useDataSource(files, { create: createInlineSource, columns: Object.fromEntries(names.map((n) => [n, 'decimal' as const])) });
    return <>{children(data)}</>;
  }
  const measures = names.map((column) => ({ column, fn: 'sum' as const }));

  it.each([['', true], ['-', true], ['', false], ['-', false]] as const)('still shows (%s, stacked %s)', async (sign, stacked) => {
    render(<Vast sign={sign}>{(data) => <BarChart data={data} label="Bars" groupBy="m" measures={measures} stacked={stacked} />}</Vast>);
    const plot = await plotOf('Bars');
    await waitFor(() => expect(plot.querySelectorAll('[data-hl-part="mark"]')).toHaveLength(7));
    const lines = [...plot.querySelectorAll('[data-hl-part="grid"]')].map((l) => Number(l.getAttribute('x1')));
    for (const mark of plot.querySelectorAll('[data-hl-part="mark"]')) {
      const from = Number(mark.getAttribute('x'));
      const width = Number(mark.getAttribute('width'));
      expect(width).toBeGreaterThanOrEqual(4);
      // the plot starts 8 units right of where the names end; a grid line need not be there
      expect(from).toBeGreaterThanOrEqual(Number(plot.querySelector('[data-hl-part="row"] text')!.getAttribute('x')) + 8 - 0.01);
      expect(from + width).toBeLessThanOrEqual(Math.max(...lines) + 0.01);
    }
  });
});

describe('chart names and group limits', () => {
  it('names each chart\'s table button after the chart, and says what pressing it will do', async () => {
    render(<Harness>{(data, state) => <><BarChart data={data} state={state} label="By city" groupBy="city" /><DonutChart data={data} state={state} label="Share" groupBy="city" /></>}</Harness>);
    const button = await screen.findByRole('button', { name: 'View By city as table' });
    expect(screen.getByRole('button', { name: 'View Share as table' })).toBeTruthy();
    fireEvent.click(button);
    expect(button.textContent).toBe('View By city as chart');
    expect(button.getAttribute('aria-pressed')).toBeNull();
  });

  it('draws the largest groups when there are more than the limit, ties by name', async () => {
    const files = [new NodeFile(['team,paid\nzed,1\nyan,5\nbo,9\nal,9\nmax,100\n'], 't.csv') as unknown as File];
    const Teams = () => {
      const data = useDataSource(files, { create: createInlineSource, columns: { paid: 'integer' } });
      return <BarChart data={data} label="Paid" groupBy="team" measures={[{ column: 'paid', fn: 'sum' }]} limit={3} />;
    };
    render(<Teams />);
    fireEvent.click(await screen.findByRole('button', { name: 'View Paid as table' }));
    expect((await screen.findAllByRole('rowheader')).map((cell) => cell.textContent)).toEqual(['max', 'al', 'bo']);
  });
});

describe('a donut with more groups than the engine gives', () => {
  it('says some are not shown, and gives no total or share of the rest', async () => {
    function Many() {
      const files = useMemo(() => [new NodeFile([['name,amount', ...Array.from({ length: 1200 }, (_, i) => `n${i},1.00`)].join('\n')], 'm.csv') as unknown as File], []);
      const data = useDataSource(files, { create: createInlineSource, columns: { amount: { type: 'decimal', scale: 2 } } });
      return <DonutChart data={data} label="Share" groupBy="name" measure={{ column: 'amount', fn: 'sum' }} />;
    }
    const view = render(<Many />);
    await screen.findByText(/Other groups are not shown/);
    fireEvent.click(screen.getByRole('button', { name: /as table/ }));
    expect(view.container.textContent).toContain('≥ 995');
    expect(view.container.textContent).not.toContain('total 1,000');
    expect(view.container.querySelector('[data-hl-part="center"]')?.textContent ?? '–').toBe('–');
  });
});
