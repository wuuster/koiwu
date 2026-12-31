import { useMemo, useState } from 'react';
import { useDataSource, useDataViewState, type UseDataSource } from '@koiwu/react-hooklink-data/react';
import { Select, StateSwitch } from '@koiwu/react-hooklink-ui/forms';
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
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import { DataLab, Lab } from './Lab';
import { makeStocks } from './sample';

// #region chart-bar
function Bars({ data }: { data: UseDataSource }) {
  const [by, setBy] = useState('city');
  const [measure, setMeasure] = useState<'sum' | 'mean' | 'count'>('sum');

  return (
    <div className="stack">
      <div className="row">
        <Select label="Group by" options={['city', 'category', 'channel', 'status'].map((value) => ({ value, label: value }))} value={by} onChange={(event) => setBy(event.target.value)} />
        <StateSwitch
          label="Measure"
          options={[{ value: 'sum', label: 'Total' }, { value: 'mean', label: 'Average' }, { value: 'count', label: 'Orders' }]}
          value={measure}
          onValueChange={(value) => setMeasure(value as typeof measure)}
        />
      </div>
      <BarChart
        data={data}
        label={`Order amount by ${by}`}
        groupBy={by}
        measures={[{ column: 'amount', fn: measure, label: measure === 'count' ? 'Orders' : 'Amount' }]}
        limit={12}
        height={300}
      />
    </div>
  );
}
// #endregion

// #region chart-donut
function Donuts({ data }: { data: UseDataSource }) {
  return (
    <div className="grid">
      <DonutChart data={data} label="Orders by status" groupBy="status" height={260} />
      <DonutChart data={data} label="Revenue by channel" groupBy="channel" measure={{ column: 'amount', fn: 'sum', label: 'Revenue' }} height={260} />
    </div>
  );
}
// #endregion

// #region chart-line
function Trends({ data }: { data: UseDataSource }) {
  const [buckets, setBuckets] = useState(48);

  return (
    <div className="stack">
      <StateSwitch
        label="Detail"
        options={[{ value: '12', label: 'Coarse' }, { value: '48', label: 'Medium' }, { value: '120', label: 'Fine' }]}
        value={String(buckets)}
        onValueChange={(value) => setBuckets(Number(value))}
      />
      <LineChart data={data} label="Revenue over time" x="date" y="amount" buckets={buckets} height={280} />
      <AreaChart data={data} label="Items sold over time" x="date" y="quantity" buckets={buckets} height={220} />
    </div>
  );
}
// #endregion

// #region chart-histogram
function Distributions({ data }: { data: UseDataSource }) {
  return (
    <div className="grid">
      <Histogram data={data} label="How big are orders?" column="amount" bins={30} height={240} />
      <Histogram data={data} label="Unit prices" column="unit_price" bins={20} height={240} />
    </div>
  );
}
// #endregion

// #region chart-scatter
function Scatter({ data }: { data: UseDataSource }) {
  return <ScatterChart data={data} label="Amount against unit price" x="unit_price" y="amount" limit={3000} height={320} />;
}
// #endregion

function Candles() {
  const file = useMemo(() => makeStocks(), []);
  return <PriceHistory file={file} />;
}

// #region chart-candles
function PriceHistory({ file }: { file: File }) {
  const prices = useDataSource([file], { columns: {
    time: 'date', open: 'number', high: 'number', low: 'number', close: 'number', volume: 'integer',
  } });
  const [bucket, setBucket] = useState<'day' | 'week' | 'month'>('week');

  return (
    <div className="stack">
      <StateSwitch
        label="One candle per"
        options={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]}
        value={bucket}
        onValueChange={(value) => setBucket(value as typeof bucket)}
      />
      <CandlestickChart data={prices} label="Share price" time="time" open="open" high="high" low="low" close="close" volume="volume" bucket={bucket} timeZone="UTC" height={340} />
    </div>
  );
}
// #endregion

// #region chart-stats
function Stats({ data }: { data: UseDataSource }) {
  return (
    <div className="stats">
      <StatCard data={data} column="amount" fn="sum" title="Revenue" unit="$" trend={{ x: 'date' }} />
      <StatCard data={data} column="id" fn="count" title="Orders" trend={{ x: 'date' }} />
      <StatCard data={data} column="quantity" fn="max" title="Most items in one order" />
      <StatCard data={data} column="amount" fn="max" title="Biggest order" unit="$" />
    </div>
  );
}

function CategoryCard({ data, category }: { data: UseDataSource; category: string }) {
  // Each card has its own view state, filtered to one category, and a sparkline that follows it.
  const state = useDataViewState({ filters: [{ column: 'category', op: 'equals', value: category }] });
  return (
    <div className="mini">
      <b>{category}</b>
      <StatCard data={data} state={state} column="amount" fn="sum" title="Revenue" unit="$" />
      <Sparkline data={data} state={state} x="date" y="amount" label={`${category} revenue over time`} width={150} height={36} />
    </div>
  );
}

export function Categories({ data }: { data: UseDataSource }) {
  return (
    <div className="minis">
      {['Books', 'Games', 'Garden', 'Home', 'Music', 'Outdoors', 'Toys', 'Wellness'].map((category) => <CategoryCard key={category} data={data} category={category} />)}
    </div>
  );
}
// #endregion

// #region chart-linked
function Linked({ data }: { data: UseDataSource }) {
  // One view state is passed to everything. Click a bar or slice, or choose a range on a line,
  // and every other chart and the table narrow to it. Charts do not filter themselves with their own selection.
  const state = useDataViewState({ pageSize: 6 });

  return (
    <div className="stack">
      <div className="stats">
        <StatCard data={data} state={state} column="amount" fn="sum" title="Revenue" unit="$" />
        <StatCard data={data} state={state} column="id" fn="count" title="Orders" />
      </div>
      <div className="grid">
        <BarChart data={data} state={state} label="Revenue by city" groupBy="city" measures={[{ column: 'amount', fn: 'sum', label: 'Revenue' }]} height={260} />
        <DonutChart data={data} state={state} label="Orders by status" groupBy="status" height={260} />
      </div>
      <LineChart data={data} state={state} label="Revenue over time" x="date" y="amount" buckets={36} height={220} />
      <DataTable data={data} state={state} label="Matching orders" toolbar={{ search: false, filters: false, columns: false, export: false }} />
      <p className="lnote">{state.filters.length ? `${state.filters.length} selection${state.filters.length === 1 ? '' : 's'} active. ` : 'No selection yet. '}<button onClick={state.reset}>Clear</button></p>
    </div>
  );
}
// #endregion

export function ChartsLab() {
  return (
    <>
      <DataLab id="chart-linked" wide title="Linked charts and table" hint="Click a bar or a slice, or choose a range on the line, and everything else narrows to match, the table included. Each chart also has a button to view it as a table for screen readers.">
        {(data) => <Linked data={data} />}
      </DataLab>
      <DataLab id="chart-stats" wide title="Stat cards and sparklines" hint="A headline number with an optional trend, and a one-line chart that fits in a card or a table cell.">
        {(data) => (
          <div className="stack">
            <Stats data={data} />
            <Categories data={data} />
          </div>
        )}
      </DataLab>
      <DataLab id="chart-bar" wide title="Bar chart" hint="Group by any column and pick what to measure. The engine totals the file, so a million rows draw as quickly as a hundred.">
        {(data) => <Bars data={data} />}
      </DataLab>
      <DataLab id="chart-donut" wide title="Donut chart" hint="Slices past the limit fold into “Other”. Tab to a slice and press Enter to choose it.">
        {(data) => <Donuts data={data} />}
      </DataLab>
      <DataLab id="chart-line" wide title="Line and area charts" hint="Rows are grouped into time buckets, so the chart never draws more points than it has pixels. Click two points, or type a From and To, to choose a range.">
        {(data) => <Trends data={data} />}
      </DataLab>
      <DataLab id="chart-histogram" wide title="Histogram" hint="The engine counts values into bins in the worker. The spike on the left is small orders; the tail is large ones.">
        {(data) => <Distributions data={data} />}
      </DataLab>
      <DataLab id="chart-scatter" wide title="Scatter chart" hint="Large files are sampled, and the chart says so. Each point can be reached with the keyboard.">
        {(data) => <Scatter data={data} />}
      </DataLab>
      <Lab id="chart-candles" wide title="Candlestick chart" hint="Half-hour prices for two years, grouped into candles in the time zone you name. Volume is shown beneath.">
        <Candles />
      </Lab>
    </>
  );
}
