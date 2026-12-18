import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';
import '@koiwu/react-hooklink-ui/charts.css';
import { useForm } from '@koiwu/react-hooklink';
import { useDataSource, useDataViewState } from '@koiwu/react-hooklink-data/react';
import { Combobox, CurrencyField, FileDrop, NumberField, Pagination, ProgressBar, SearchField, Skeleton, Slider, StateSwitch, Steps, TextField, Tooltip } from '@koiwu/react-hooklink-ui/forms';
import { AreaChart, BarChart, CandlestickChart, DonutChart, Histogram, LineChart, ScatterChart, Sparkline, StatCard } from '@koiwu/react-hooklink-ui/charts';
import { DataFilters, DataTable } from '@koiwu/react-hooklink-ui/table';
import { useMemo, useState, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { Gallery } from '../../src/forms/Gallery';

const states = (count: number) => Array.from({ length: count }, (_, i) => ({ value: `s${i}`, label: `State ${i + 1}` }));

/** Every count from 2 to 7, each with its first, a middle and its last state chosen in turn. */
function Matrix() {
  const [picked, setPicked] = useState<Record<string, string>>({});
  return (
    <div>
      {[2, 3, 4, 5, 6, 7].map((count) => (
        <StateSwitch
          key={count}
          label={`${count} states`}
          options={states(count)}
          value={picked[count] ?? 's0'}
          onValueChange={(value) => setPicked({ ...picked, [count]: value })}
          name={`m${count}`}
        />
      ))}
    </div>
  );
}

const THOUSAND = Array.from({ length: 1000 }, (_, i) => `f${i}`);
const thousandValues = Object.fromEntries(THOUSAND.map((name) => [name, ''])) as Record<string, string>;

/** 1,000 bound text fields, for timing a keystroke. */
function Thousand() {
  const form = useForm({ initialValues: thousandValues, fields: { f0: { validate: (value) => (value ? undefined : 'Required') } } });
  return (
    <form {...form.formProps} aria-label="Thousand fields">
      {THOUSAND.map((name) => (
        <TextField key={name} form={form} name={name} label={name} />
      ))}
    </form>
  );
}

// How long the page spends on each input event: from the browser handing it to the document, before
// React sees it, to after React has handled it and updated the page (React updates inside its own
// handler for typing, so by the time the event reaches the document again the page is current).
const timing = { start: 0, input: [] as number[] };
document.addEventListener('input', () => (timing.start = performance.now()), true);
document.addEventListener('input', () => timing.input.push(performance.now() - timing.start));
Object.assign(window, { hooklinkTiming: timing });

const cities = [
  { value: 'par', label: 'Paris' },
  { value: 'rom', label: 'Rome' },
  { value: 'ber', label: 'Berlin' },
  { value: 'lis', label: 'Lisbon', disabled: true },
];

function PaginationCase() {
  const [page, setPage] = useState(1);
  return (
    <div>
      <p id="where">Page {page}</p>
      <Pagination page={page} pageCount={5} onPageChange={setPage} />
    </div>
  );
}

function StepsCase() {
  const [current, setCurrent] = useState(2);
  return (
    <div>
      <p id="where">Step {current + 1}</p>
      <Steps steps={[{ label: 'Account' }, { label: 'Payment' }, { label: 'Review' }]} current={current} onStepChange={setCurrent} />
    </div>
  );
}

function Fields() {
  const [value, setValue] = useState<string>('');
  return (
    <div style={{ display: 'grid', gap: '1rem', maxWidth: '24rem' }}>
      <SearchField label="Search" value={value} onChange={(event) => setValue(event.target.value)} />
      <NumberField label="Quantity" defaultValue={3} min={1} max={10} />
      <CurrencyField label="Amount" currency="USD" />
      <Slider label="Volume" defaultValue={40} />
    </div>
  );
}

/**
 * The data table over a file made here (`rows`, default 300) or chosen from disk (the picker, for the big ones).
 * Options in the address: mode=scroll, editable, selectable, rowHeight, height (of a scrolling table), filters.
 */
function TableCase() {
  const query = new URLSearchParams(location.search);
  const rows = Number(query.get('rows') ?? 300);
  const made = useMemo(() => {
    if (rows === 0) return [];
    const parts: string[] = ['id,name,amount,active,city\n'];
    for (let i = 1; i <= rows; i++) parts.push(`${i},Name ${String(i).padStart(7, '0')},${(((i * 37) % 100000) / 100).toFixed(2)},${i % 2 === 0},${['Oslo', 'Lima', 'Pune', 'Kyiv'][i % 4]}\n`);
    return [new File(parts, 'made.csv', { type: 'text/csv' })];
  }, [rows]);
  const [picked, setPicked] = useState<File[] | null>(null);
  const data = useDataSource(picked ?? made, { columns: { id: 'integer', amount: { type: 'decimal', scale: 2 }, active: 'boolean' } });
  const state = useDataViewState({ pageSize: 25 });
  const height = query.get('height');
  const rowHeight = Number(query.get('rowHeight') ?? 40);
  Object.assign(window, { tableData: data });
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <label>
        Choose a file
        <input type="file" id="picker" onChange={(event) => setPicked([...(event.target.files ?? [])])} />
      </label>
      {query.has('filters') && <DataFilters data={data} state={state} />}
      <div style={height ? ({ '--hl-table-height': `${height}px` } as React.CSSProperties) : undefined}>
        <DataTable
          data={data}
          state={state}
          label="Orders"
          mode={query.get('mode') === 'scroll' ? 'scroll' : 'pages'}
          editable={query.has('editable')}
          selectable={query.has('selectable')}
          rowHeight={rowHeight}
          toolbar={query.has('filters') ? { search: true, columns: true, export: true } : true}
        />
      </div>
    </div>
  );
}

/**
 * Every chart over one hourly file made here (`rows`, default 720: thirty days), linked to a table through one view
 * state. Options: dark data in the address as for the table, `only=bar,line,...` to show some charts.
 */
function ChartsCase() {
  const query = new URLSearchParams(location.search);
  const rows = Number(query.get('rows') ?? 720);
  const only = query.get('only')?.split(',');
  const show = (name: string) => !only || only.includes(name);
  const made = useMemo(() => {
    const parts: string[] = ['ts,city,amount,open,high,low,close,volume\n'];
    const start = Date.UTC(2026, 0, 1);
    for (let i = 0; i < rows; i++) {
      const base = 100 + Math.sin(i / 40) * 20 + (i % 7);
      const open = base.toFixed(2);
      const close = (base + Math.sin(i) * 2).toFixed(2);
      parts.push(`${new Date(start + i * 3_600_000).toISOString()},${['Oslo', 'Lima', 'Pune', 'Kyiv'][i % 4]},${(((i * 37) % 1000) / 10).toFixed(1)},${open},${(base + 4).toFixed(2)},${(base - 4).toFixed(2)},${close},${100 + (i % 50)}\n`);
    }
    return [new File(parts, 'hourly.csv', { type: 'text/csv' })];
  }, [rows]);
  const data = useDataSource(made, { columns: { ts: 'date', amount: 'number', open: { type: 'decimal', scale: 2 }, high: { type: 'decimal', scale: 2 }, low: { type: 'decimal', scale: 2 }, close: { type: 'decimal', scale: 2 }, volume: 'integer' } });
  const state = useDataViewState({ pageSize: 10 });
  Object.assign(window, { chartData: data, chartState: state });
  return (
    <div style={{ display: 'grid', gap: '1.5rem', maxWidth: '60rem' }}>
      <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
        <StatCard data={data} state={state} column="amount" fn="sum" title="Total amount" trend={{ x: 'ts' }} />
        <StatCard data={data} state={state} column="amount" fn="count" title="Rows" />
        <span>
          Trend <Sparkline data={data} state={state} x="ts" y="amount" label="Amount trend" />
        </span>
      </div>
      {show('bar') && <BarChart data={data} state={state} label="Amount by city" groupBy="city" measures={[{ column: 'amount', fn: 'sum' }]} />}
      {show('stacked') && <BarChart data={data} state={state} label="Amount and volume by city" groupBy="city" measures={[{ column: 'amount', fn: 'sum' }, { column: 'volume', fn: 'sum' }]} stacked />}
      {show('donut') && <DonutChart data={data} state={state} label="Rows by city" groupBy="city" />}
      {show('line') && <LineChart data={data} state={state} label="Amount over time" x="ts" y="amount" buckets={Number(query.get('buckets') ?? 600)} />}
      {show('area') && <AreaChart data={data} state={state} label="Close over time" x="ts" y={['close', 'open']} />}
      {show('hist') && <Histogram data={data} state={state} label="Distribution of amount" column="amount" bins={20} />}
      {show('scatter') && <ScatterChart data={data} state={state} label="Close against open" x="open" y="close" limit={Number(query.get('limit') ?? 2000)} />}
      {show('candles') && <CandlestickChart data={data} state={state} label="Price by day" time="ts" open="open" high="high" low="low" close="close" volume="volume" bucket="day" />}
      <DataTable data={data} state={state} label="Hourly rows" />
    </div>
  );
}

/** The charts and the table over a file chosen from disk (the 100 MB speed checks). */
function BigChartsCase() {
  const [picked, setPicked] = useState<File[] | null>(null);
  const data = useDataSource(picked ?? [], { columns: { amount: 'number', qty: 'integer', date: 'date', id: 'integer' } });
  const state = useDataViewState({ pageSize: 25 });
  return (
    <div style={{ display: 'grid', gap: '1rem', maxWidth: '60rem' }}>
      <input type="file" id="picker" onChange={(event) => setPicked([...(event.target.files ?? [])])} />
      <StatCard data={data} state={state} column="amount" fn="count" title="Rows" />
      <BarChart data={data} state={state} label="Rows by city" groupBy="city" />
      <Histogram data={data} state={state} label="Amount" column="amount" bins={40} />
      <LineChart data={data} state={state} label="Amount by date" x="date" y="amount" />
      <ScatterChart data={data} state={state} label="Amount by quantity" x="qty" y="amount" />
      <DataTable data={data} state={state} label="Rows" />
    </div>
  );
}

const cases: Record<string, ComponentType> = {
  charts: ChartsCase,
  chartsbig: BigChartsCase,
  table: TableCase,
  combobox: () => (
    <div style={{ maxWidth: '24rem', minHeight: '22rem' }}>
      <Combobox label="City" options={cities} />
    </div>
  ),
  tooltip: () => (
    <div style={{ padding: '6rem 2rem' }}>
      <Tooltip content="Saves the form">
        {(trigger) => (
          <button type="button" {...trigger}>
            Save draft
          </button>
        )}
      </Tooltip>
    </div>
  ),
  files: () => (
    <div style={{ maxWidth: '32rem' }}>
      <FileDrop label="Photos" accept="image/*" multiple maxSize={1000} />
    </div>
  ),
  fields: Fields,
  slider: () => (
    <div style={{ maxWidth: '24rem' }}>
      <Slider label="Volume" min={0} max={10} defaultValue={5} />
    </div>
  ),
  display: () => (
    <div style={{ display: 'grid', gap: '1rem', maxWidth: '24rem' }}>
      <ProgressBar label="Uploading" value={42} />
      <ProgressBar label="Preparing" />
      <Skeleton lines={3} />
    </div>
  ),
  pagination: PaginationCase,
  steps: StepsCase,
  thousand: Thousand,
  gallery: Gallery,
  invalid: () => <Gallery invalid />,
  matrix: Matrix,
};

const params = new URLSearchParams(location.search);
const Case = cases[params.get('case') ?? ''];
const theme = params.get('theme');
if (theme) document.documentElement.dataset.hlTheme = theme;
const dir = params.get('dir');
if (dir) document.documentElement.dir = dir;
document.body.style.margin = '1rem';
// The page paints its own background from the same tokens as the text that sits on it.
document.body.style.background = 'var(--hl-color-surface)';
document.body.style.color = 'var(--hl-color-text)';
createRoot(document.getElementById('root')!).render(Case ? <Case /> : <p>No such case</p>);
