import { type ComponentType, useMemo, useState } from 'react';
import { useForm, useInterval } from '@koiwu/react-hooklink';
import {
  useChartData,
  useChartDataSet,
  useDataGroups,
  useDataHistory,
  useDataSummaries,
  useDataSource,
  useDataSummary,
  useDataView,
  useDataViewState,
  useSavedView,
  type UseDataSource,
} from '@koiwu/react-hooklink-data/react';
import {
  Checkbox,
  CheckboxGroup,
  Combobox,
  CurrencyField,
  DateField,
  ErrorSummary,
  Field,
  FileDrop,
  NumberField,
  PasswordField,
  Pagination,
  ProgressBar,
  RadioGroup,
  SearchField,
  Select,
  Skeleton,
  Slider,
  StateSwitch,
  Steps,
  SubmitButton,
  Switch,
  TextArea,
  TextField,
  Tooltip,
} from '@koiwu/react-hooklink-ui/forms';
import { ColumnFilter, DataFilters, DataTable } from '@koiwu/react-hooklink-ui/table';
import {
  AreaChart,
  BarChart,
  CandlestickChart,
  DonutChart,
  Histogram,
  LineChart,
  ScatterChart,
  Sparkline,
  StatCard,
} from '@koiwu/react-hooklink-ui/charts';
import type { ComponentName } from '../components';
import { makeStocks, stockColumns } from './sample';

// ---------- Form fields ----------

// #region c-TextField
function TextFieldDemo() {
  const [name, setName] = useState('');
  return (
    <div className="stack">
      <TextField label="Full name" hint="Enter at least three characters." error={name.length > 0 && name.length < 3 ? 'Enter at least three characters.' : undefined} autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} required />
      <TextField label="Email" type="email" autoComplete="email" />
      <p role="status" className="lnote">Typed so far: <code>{name || 'nothing'}</code></p>
    </div>
  );
}
// #endregion

// #region c-PasswordField
function PasswordFieldDemo() {
  return <PasswordField label="Password" hint="8 characters or more." autoComplete="new-password" />;
}
// #endregion

// #region c-TextArea
function TextAreaDemo() {
  const [text, setText] = useState('');
  return <TextArea label="Message" rows={4} maxLength={200} value={text} onChange={(event) => setText(event.target.value)} hint={`${200 - text.length} characters left`} />;
}
// #endregion

// #region c-SearchField
function SearchFieldDemo() {
  const [query, setQuery] = useState('');
  const [last, setLast] = useState('');
  return (
    <div className="stack">
      <SearchField label="Search" value={query} onChange={(event) => setQuery(event.target.value)} onSearch={setLast} />
      <p role="status" className="lnote">{last ? `Searched for “${last}”.` : 'Type, press Enter to search, Escape to clear.'}</p>
    </div>
  );
}
// #endregion

// #region c-DateField
function DateFieldDemo() {
  const [day, setDay] = useState('2026-12-24');
  return (
    <div className="stack">
      <DateField label="Delivery day" min="2026-12-19" max="2027-03-31" value={day} onChange={(event) => setDay(event.target.value)} />
      <p className="lnote">The value is the text <code>{day || '(empty)'}</code>, not a Date.</p>
    </div>
  );
}
// #endregion

// #region c-NumberField
function NumberFieldDemo() {
  const [guests, setGuests] = useState<number | null>(2);
  return (
    <div className="stack">
      <NumberField label="Guests" min={1} max={12} value={guests} onValueChange={(value) => setGuests(value ?? null)} hint="Arrow keys step. Page Up and Down step ten." />
      <p className="lnote">Value: <code>{String(guests)}</code></p>
    </div>
  );
}
// #endregion

// #region c-CurrencyField
function CurrencyFieldDemo() {
  const [price, setPrice] = useState('19.9');
  return (
    <div className="stack">
      <CurrencyField label="Price" currency="USD" value={price} onValueChange={setPrice} />
      <p className="lnote">Held as the text <code>{price}</code>. Leave the field to format the amount in USD.</p>
    </div>
  );
}
// #endregion

// #region c-Select
function SelectDemo() {
  const [plan, setPlan] = useState('');
  return (
    <Select
      label="Plan"
      placeholder="Choose a plan"
      options={[{ value: 'free', label: 'Free' }, { value: 'team', label: 'Team' }, { value: 'business', label: 'Business' }]}
      value={plan}
      onChange={(event) => setPlan(event.target.value)}
      hint={plan ? `You chose ${plan}.` : 'Nothing chosen yet.'}
    />
  );
}
// #endregion

// #region c-Combobox
const fruits = ['Apple', 'Apricot', 'Banana', 'Blueberry', 'Cherry', 'Fig', 'Grape', 'Kiwi', 'Lemon', 'Mango', 'Orange', 'Papaya', 'Peach', 'Pear', 'Plum'].map((name) => ({ value: name.toLowerCase(), label: name }));

function ComboboxDemo() {
  const [fruit, setFruit] = useState('');
  return <Combobox label="Fruit" options={fruits} value={fruit} onValueChange={setFruit} limit={6} hint={fruit ? `Selected value: ${fruit}` : 'Choose a fruit from the list.'} />;
}
// #endregion

// #region c-Slider
function SliderDemo() {
  const [volume, setVolume] = useState(40);
  return <Slider label="Volume" value={volume} onValueChange={setVolume} min={0} max={100} step={5} formatValue={(value) => `${value} percent`} />;
}
// #endregion

// #region c-FileDrop
function FileDropDemo() {
  const [files, setFiles] = useState<File[]>([]);
  return <FileDrop label="Attachments" hint="PNG or PDF, up to 1 MB." accept=".png,.pdf" multiple maxSize={1_000_000} files={files} onFilesChange={setFiles} />;
}
// #endregion

// ---------- Choices ----------

// #region c-Checkbox
function CheckboxDemo() {
  const [agree, setAgree] = useState(false);
  return <Checkbox label="I accept the terms of use" checked={agree} onChange={(event) => setAgree(event.target.checked)} hint={agree ? 'Thank you.' : 'Required to continue.'} />;
}
// #endregion

// #region c-Switch
function SwitchDemo() {
  const [on, setOn] = useState(true);
  return <Switch label="Notifications" checked={on} onChange={(event) => setOn(event.target.checked)} hint={on ? 'On: you will get an email.' : 'Off.'} />;
}
// #endregion

// #region c-RadioGroup
function RadioGroupDemo() {
  const [size, setSize] = useState('m');
  return (
    <RadioGroup
      label="Size"
      options={[{ value: 's', label: 'Small' }, { value: 'm', label: 'Medium' }, { value: 'l', label: 'Large' }]}
      value={size}
      onValueChange={setSize}
    />
  );
}
// #endregion

// #region c-StateSwitch
function StateSwitchDemo() {
  const [mode, setMode] = useState('auto');
  return (
    <StateSwitch
      label="Heating"
      hint={`Mode: ${mode}`}
      options={[{ value: 'off', label: 'Off' }, { value: 'auto', label: 'Auto' }, { value: 'on', label: 'On' }]}
      value={mode}
      onValueChange={setMode}
    />
  );
}
// #endregion

// #region c-CheckboxGroup
function CheckboxGroupDemo() {
  const [toppings, setToppings] = useState<string[]>(['cheese']);
  return (
    <div className="stack">
      <CheckboxGroup
        label="Toppings"
        options={[{ value: 'cheese', label: 'Cheese' }, { value: 'mushroom', label: 'Mushroom' }, { value: 'olive', label: 'Olives' }]}
        value={toppings}
        onValueChange={setToppings}
      />
      <p className="lnote">Value: <code>{JSON.stringify(toppings)}</code></p>
    </div>
  );
}
// #endregion

// ---------- Form parts ----------

// #region c-Field
function FieldDemo() {
  const [colour, setColour] = useState('#b49aff');
  return (
    <Field label="Accent colour" hint="Any control can sit inside a Field.">
      {(control) => <input {...control} type="color" value={colour} onChange={(event) => setColour(event.target.value)} />}
    </Field>
  );
}
// #endregion

// #region c-SubmitButton
function SubmitButtonDemo() {
  const [done, setDone] = useState(0);
  const form = useForm({
    initialValues: { note: 'Hello' },
    onSubmit: async () => {
      await new Promise((resolve) => setTimeout(resolve, 1200));
      setDone((n) => n + 1);
    },
  });
  return (
    <form {...form.formProps} className="stack">
      <TextField form={form} name="note" label="Note" />
      <SubmitButton form={form}>{form.submitting ? 'Saving…' : 'Save'}</SubmitButton>
      <p role="status" className="lnote">Saved {done} time{done === 1 ? '' : 's'}. Press it twice quickly: the second press is ignored.</p>
    </form>
  );
}
// #endregion

// #region c-ErrorSummary
function ErrorSummaryDemo() {
  const form = useForm({
    initialValues: { name: '', email: '' },
    fields: {
      name: { validate: (value) => (String(value).trim() ? undefined : 'Enter your name') },
      email: { validate: (value) => (String(value).includes('@') ? undefined : 'Enter an email address') },
    },
  });
  return (
    <form {...form.formProps} className="stack">
      <ErrorSummary form={form} headingLevel={3} title="There is a problem" labels={{ name: 'Name', email: 'Email' }} />
      <TextField form={form} name="name" label="Name" />
      <TextField form={form} name="email" label="Email" type="email" />
      <SubmitButton form={form}>Send</SubmitButton>
    </form>
  );
}
// #endregion

// ---------- Feedback and navigation ----------

// #region c-ProgressBar
function ProgressBarDemo() {
  const [value, setValue] = useState(10);
  useInterval(() => setValue((n) => (n >= 100 ? 0 : n + 5)), 250);
  return (
    <div className="stack">
      <ProgressBar label="Uploading report.pdf" value={value} />
      <ProgressBar label="Preparing" />
      <ProgressBar label="Files" value={3} max={12} formatValue={(n, max) => `${n} of ${max} files`} />
    </div>
  );
}
// #endregion

// #region c-Skeleton
function SkeletonDemo() {
  return (
    <div className="stack">
      <Skeleton label="Loading comments" lines={3} />
      <div className="row">
        <Skeleton shape="circle" label="Loading avatar" />
        <Skeleton shape="rect" label="Loading image" />
      </div>
    </div>
  );
}
// #endregion

// #region c-Pagination
function PaginationDemo() {
  const [page, setPage] = useState(5);
  return (
    <div className="stack">
      <Pagination page={page} pageCount={30} onPageChange={setPage} />
      <p role="status" className="lnote">Page {page} of 30</p>
    </div>
  );
}
// #endregion

// #region c-Steps
function StepsDemo() {
  const [step, setStep] = useState(1);
  const steps = [{ label: 'Account', description: 'Your details' }, { label: 'Payment' }, { label: 'Review' }];
  return (
    <div className="stack">
      <Steps steps={steps} current={step} onStepChange={setStep} />
      <div className="row">
        <button disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
        <button disabled={step === steps.length - 1} onClick={() => setStep(step + 1)}>Next</button>
      </div>
    </div>
  );
}
// #endregion

// #region c-Tooltip
function TooltipDemo() {
  return (
    <Tooltip content="Saves the form without sending it" placement="bottom">
      {(trigger) => <button type="button" {...trigger}>Save draft</button>}
    </Tooltip>
  );
}
// #endregion

// ---------- Table ----------

// #region c-DataTable
function DataTableDemo({ data }: { data: UseDataSource }) {
  return <DataTable data={data} label="Orders" initialState={{ pageSize: 8 }} />;
}
// #endregion

// #region c-DataFilters
function DataFiltersDemo({ data }: { data: UseDataSource }) {
  const state = useDataViewState({ pageSize: 5 });
  return (
    <div className="stack">
      <DataFilters data={data} state={state} columns={['city', 'status']} label="Filter orders" />
      <DataTable data={data} state={state} label="Filtered orders" toolbar={false} />
    </div>
  );
}
// #endregion

// #region c-ColumnFilter
function ColumnFilterDemo({ data }: { data: UseDataSource }) {
  const state = useDataViewState();
  const amount = data.snapshot.columns.find((column) => column.key === 'quantity');
  if (!amount) return <p>Waiting for the file…</p>;
  return (
    <div className="stack">
      <ColumnFilter column={amount} header="Quantity" filter={state.filters.find((f) => f.column === 'quantity')} onChange={(filter) => state.setColumnFilter('quantity', filter)} />
      <pre className="plain">{JSON.stringify(state.filters, null, 1) || '[]'}</pre>
    </div>
  );
}
// #endregion

// ---------- Charts ----------

// #region c-BarChart
function BarChartDemo({ data }: { data: UseDataSource }) {
  return <BarChart data={data} label="Revenue by category" groupBy="category" measures={[{ column: 'amount', fn: 'sum', label: 'Revenue' }]} height={280} />;
}
// #endregion

// #region c-DonutChart
function DonutChartDemo({ data }: { data: UseDataSource }) {
  return <DonutChart data={data} label="Orders by channel" groupBy="channel" height={260} />;
}
// #endregion

// #region c-LineChart
function LineChartDemo({ data }: { data: UseDataSource }) {
  return <LineChart data={data} label="Revenue over time" x="date" y="amount" buckets={48} height={260} />;
}
// #endregion

// #region c-AreaChart
function AreaChartDemo({ data }: { data: UseDataSource }) {
  return <AreaChart data={data} label="Items sold over time" x="date" y="quantity" buckets={48} height={240} />;
}
// #endregion

// #region c-Histogram
function HistogramDemo({ data }: { data: UseDataSource }) {
  return <Histogram data={data} label="Order sizes" column="amount" bins={30} height={240} />;
}
// #endregion

// #region c-ScatterChart
function ScatterChartDemo({ data }: { data: UseDataSource }) {
  return <ScatterChart data={data} label="Amount against unit price" x="unit_price" y="amount" limit={2000} height={300} />;
}
// #endregion

// #region c-CandlestickChart
function CandlestickChartDemo() {
  // makeStocks() builds a CSV File of prices for this page. Use your own file here.
  const file = useMemo(() => makeStocks(), []);
  const prices = useDataSource([file], { columns: stockColumns });
  return <CandlestickChart data={prices} label="Share price" time="time" open="open" high="high" low="low" close="close" volume="volume" bucket="week" timeZone="UTC" height={320} />;
}
// #endregion

// #region c-Sparkline
function SparklineDemo({ data }: { data: UseDataSource }) {
  return (
    <p className="row">
      Revenue this year <Sparkline data={data} x="date" y="amount" label="Revenue over time" width={160} height={32} />
    </p>
  );
}
// #endregion

// #region c-StatCard
function StatCardDemo({ data }: { data: UseDataSource }) {
  return (
    <div className="stats">
      <StatCard data={data} column="amount" fn="sum" title="Revenue" unit="$" trend={{ x: 'date' }} />
      <StatCard data={data} column="quantity" fn="max" title="Most items in one order" />
    </div>
  );
}
// #endregion

// ---------- Data hooks ----------

// #region c-useDataSource
function UseDataSourceDemo({ data }: { data: UseDataSource }) {
  const { status, progress, rowCount, columns, revision } = data.snapshot;
  return (
    <dl className="facts">
      <div><dt>status</dt><dd>{status}</dd></div>
      <div><dt>progress</dt><dd>{Math.round(progress * 100)}%</dd></div>
      <div><dt>rowCount</dt><dd>{rowCount.toLocaleString()}</dd></div>
      <div><dt>revision</dt><dd>{revision}</dd></div>
      <div><dt>columns</dt><dd>{columns.map((column) => `${column.key}:${column.type}`).join(', ')}</dd></div>
    </dl>
  );
}
// #endregion

// #region c-useDataViewState
function UseDataViewStateDemo() {
  const state = useDataViewState({ pageSize: 10 });
  return (
    <div className="stack">
      <div className="row">
        <button onClick={() => state.toggleSort('amount')}>Sort by amount</button>
        <button onClick={() => state.setColumnFilter('city', { op: 'equals', value: 'Paris' })}>Only Paris</button>
        <button onClick={() => state.setSearch('Customer 1')}>Search “Customer 1”</button>
        <button onClick={state.reset}>Reset</button>
      </div>
      <pre className="plain">{JSON.stringify(state.query, null, 1)}</pre>
    </div>
  );
}
// #endregion

// #region c-useDataView
function UseDataViewDemo({ data }: { data: UseDataSource }) {
  const query = useMemo(() => ({ sort: [{ column: 'amount', direction: 'desc' as const }] }), []);
  const view = useDataView(data, query, { offset: 0, limit: 5, columns: ['id', 'city', 'amount'] });
  return (
    <ol className="rows">
      {view.rows.map((row) => <li key={row.id}>{row.cells.join(' · ')}</li>)}
      <li className="lnote">{view.total.toLocaleString()} rows in all{view.loading ? ', loading…' : ''}</li>
    </ol>
  );
}
// #endregion

// #region c-useDataSummary
function UseDataSummaryDemo({ data }: { data: UseDataSource }) {
  const { stats } = useDataSummary(data, 'amount');
  if (!stats) return <p>Reading…</p>;
  // format() reads the engine's exact text itself. Number() would round a large figure.
  const figure = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  return <p>{stats.count.toLocaleString()} orders, from {stats.min} to {stats.max}, mean {stats.mean ? figure.format(stats.mean as `${number}`) : '–'}, total {stats.sum ? figure.format(stats.sum as `${number}`) : '–'}.</p>;
}
// #endregion

// #region c-useDataSummaries
function UseDataSummariesDemo({ data }: { data: UseDataSource }) {
  const { stats } = useDataSummaries(data, ['amount', 'quantity', 'rating']);
  // format() reads the engine's exact text itself. Number() would round a large figure.
  const figure = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
  return (
    <ul className="rows">
      {Object.entries(stats ?? {}).map(([key, s]) => <li key={key}><b>{key}</b>: {s.count.toLocaleString()} values, {s.missing} missing, mean {s.mean ? figure.format(s.mean as `${number}`) : '–'}</li>)}
    </ul>
  );
}
// #endregion

// #region c-useDataGroups
function UseDataGroupsDemo({ data }: { data: UseDataSource }) {
  const spec = useMemo(() => ({ groupBy: 'city', measures: [{ column: 'amount', fn: 'sum' as const }], limit: 5 }), []);
  const { groups } = useDataGroups(data, spec);
  // format() reads the engine's exact text itself. Number() would round a large figure.
  const whole = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 });
  return (
    <ol className="rows">
      {(groups ?? []).map((group) => <li key={group.key}>{group.key}: ${whole.format((group.values[0] ?? '0') as `${number}`)} from {group.count.toLocaleString()} orders</li>)}
    </ol>
  );
}
// #endregion

// #region c-useChartData
function UseChartDataDemo({ data }: { data: UseDataSource }) {
  const spec = useMemo(() => ({ kind: 'histogram' as const, column: 'amount', bins: 8 }), []);
  const { chart } = useChartData(data, spec);
  if (chart?.kind !== 'histogram') return <p>Reading…</p>;
  return (
    <ol className="rows">
      {chart.counts.map((count, i) => <li key={i}>{Math.round(chart.edges[i]!)} to {Math.round(chart.edges[i + 1]!)}: {count.toLocaleString()} orders</li>)}
    </ol>
  );
}
// #endregion

// #region c-useChartDataSet
function UseChartDataSetDemo({ data }: { data: UseDataSource }) {
  const specs = useMemo(
    () => [
      { kind: 'histogram' as const, column: 'amount', bins: 10 },
      { kind: 'series' as const, x: 'date', y: 'amount', buckets: 12 },
    ],
    [],
  );
  const { charts } = useChartDataSet(data, specs);
  return <p>{charts ? charts.map((chart) => chart.kind).join(' and ') + ' were computed in one pass.' : 'Reading…'}</p>;
}
// #endregion

// #region c-useSavedView
function UseSavedViewDemo({ data }: { data: UseDataSource }) {
  const state = useDataViewState({ pageSize: 5 });
  const saved = useSavedView(state, { key: 'docs-saved-view-demo', search: true });
  return (
    <div className="stack">
      <div className="row">
        <button onClick={() => state.toggleSort('amount')}>Sort by amount</button>
        <button onClick={saved.save}>Save</button>
        <button onClick={() => saved.restore()} disabled={!saved.saved}>Restore</button>
        <button onClick={saved.clear} disabled={!saved.saved}>Forget</button>
      </div>
      <p role="status" className="lnote">{saved.saved ? 'A view is saved in this browser.' : 'Nothing saved.'} Sort: <code>{JSON.stringify(state.sort)}</code></p>
      <DataTable data={data} state={state} label="Orders" toolbar={false} />
    </div>
  );
}
// #endregion

// #region c-useDataHistory
function UseDataHistoryDemo({ data }: { data: UseDataSource }) {
  const history = useDataHistory(data);
  const view = useDataView(data, {}, { offset: 0, limit: 1, columns: ['id', 'quantity'] });
  const row = view.rows[0];
  return (
    <div className="row">
      <span>Order {row?.cells[0]}: quantity <b>{row?.cells[1]}</b></span>
      <button disabled={!row || history.busy} onClick={() => row && void history.apply([{ row: row.row, column: 'quantity', value: String(Number(row.cells[1]) + 1), expected: row.cells[1] }])}>+1</button>
      <button disabled={!history.canUndo} onClick={() => void history.undo()}>Undo</button>
      <button disabled={!history.canRedo} onClick={() => void history.redo()}>Redo</button>
    </div>
  );
}
// #endregion

/** Demos that need no data, and demos that are given the page's data source. */
export const plainDemos: Partial<Record<ComponentName, ComponentType>> = {
  TextField: TextFieldDemo, PasswordField: PasswordFieldDemo, TextArea: TextAreaDemo, SearchField: SearchFieldDemo,
  DateField: DateFieldDemo, NumberField: NumberFieldDemo, CurrencyField: CurrencyFieldDemo, Select: SelectDemo,
  Combobox: ComboboxDemo, Slider: SliderDemo, FileDrop: FileDropDemo, Checkbox: CheckboxDemo, Switch: SwitchDemo,
  RadioGroup: RadioGroupDemo, StateSwitch: StateSwitchDemo, CheckboxGroup: CheckboxGroupDemo, Field: FieldDemo,
  SubmitButton: SubmitButtonDemo, ErrorSummary: ErrorSummaryDemo, ProgressBar: ProgressBarDemo, Skeleton: SkeletonDemo,
  Pagination: PaginationDemo, Steps: StepsDemo, Tooltip: TooltipDemo, CandlestickChart: CandlestickChartDemo,
  useDataViewState: UseDataViewStateDemo,
};

export const dataDemos: Partial<Record<ComponentName, ComponentType<{ data: UseDataSource }>>> = {
  DataTable: DataTableDemo, DataFilters: DataFiltersDemo, ColumnFilter: ColumnFilterDemo, BarChart: BarChartDemo,
  DonutChart: DonutChartDemo, LineChart: LineChartDemo, AreaChart: AreaChartDemo, Histogram: HistogramDemo,
  ScatterChart: ScatterChartDemo, Sparkline: SparklineDemo, StatCard: StatCardDemo, useDataSource: UseDataSourceDemo,
  useDataView: UseDataViewDemo, useDataSummary: UseDataSummaryDemo, useDataSummaries: UseDataSummariesDemo,
  useDataGroups: UseDataGroupsDemo, useChartData: UseChartDataDemo, useChartDataSet: UseChartDataSetDemo,
  useSavedView: UseSavedViewDemo, useDataHistory: UseDataHistoryDemo,
};
