import { useEffect, useRef } from 'react';
import { useDataViewState, type UseDataSource } from '@koiwu/react-hooklink-data/react';
import { BarChart, DonutChart, Histogram, LineChart, StatCard } from '@koiwu/react-hooklink-ui/charts';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import { DataLab } from './Lab';

// #region dashboard
/** "unit_price" becomes "Unit price" for a chart title. */
const nice = (key: string) => key.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());

const numeric = ['number', 'integer', 'decimal'];
const measureNames = ['amount', 'total', 'price', 'revenue', 'sales', 'value', 'cost', 'score'];
const groupNames = ['category', 'type', 'status', 'region', 'country', 'city', 'channel'];

/** Picks columns by name first, then by type, so the same dashboard fits files it has never seen. */
function Dashboard({ data }: { data: UseDataSource }) {
  const state = useDataViewState({ pageSize: 8 });
  const columns = data.snapshot.columns;
  const measure = columns.find((c) => measureNames.includes(c.key.toLowerCase())) ?? columns.find((c) => numeric.includes(c.type) && !/id$/i.test(c.key));
  const group = columns.find((c) => groupNames.includes(c.key.toLowerCase())) ?? columns.find((c) => c.type === 'text' && !/id|name/i.test(c.key));
  const second = columns.find((c) => c.type === 'text' && c !== group && !/id|name/i.test(c.key));
  const when = columns.find((c) => c.type === 'date');
  const untyped = columns.filter((c) => c.suggestion);

  // A file you open has only text columns until a type is chosen. Take the engine's suggestions.
  const applied = useRef(new Set<string>());
  useEffect(() => {
    if (data.snapshot.status !== 'ready') return;
    for (const column of untyped) {
      if (applied.current.has(column.key)) continue;
      applied.current.add(column.key);
      const { type, scale } = column.suggestion!;
      void data.source?.setColumnType?.(column.key, { type, scale });
    }
  }, [data.snapshot.status, data.snapshot.revision]); // eslint-disable-line react-hooks/exhaustive-deps

  if (data.snapshot.status !== 'ready') return <p role="status">Waiting for the file…</p>;

  return (
    <div className="stack">
      <div className="stats">
        {measure && <StatCard data={data} state={state} column={measure.key} fn="sum" title={`Total ${nice(measure.key).toLowerCase()}`} trend={when ? { x: when.key } : undefined} />}
        {measure && <StatCard data={data} state={state} column={measure.key} fn="min" title={`Smallest ${nice(measure.key).toLowerCase()}`} />}
        {measure && <StatCard data={data} state={state} column={measure.key} fn="max" title={`Largest ${nice(measure.key).toLowerCase()}`} />}
        {columns[0] && <StatCard data={data} state={state} column={columns[0].key} fn="count" title="Rows" />}
      </div>
      <div className="grid">
        {group && measure && (
          <BarChart data={data} state={state} label={`${nice(measure.key)} by ${nice(group.key).toLowerCase()}`} groupBy={group.key} measures={[{ column: measure.key, fn: 'sum' }]} limit={10} height={280} />
        )}
        {second && <DonutChart data={data} state={state} label={`Rows by ${nice(second.key).toLowerCase()}`} groupBy={second.key} height={280} />}
      </div>
      {when && measure && <LineChart data={data} state={state} label={`${nice(measure.key)} over time`} x={when.key} y={measure.key} buckets={60} height={240} />}
      {measure && <Histogram data={data} state={state} label={`Spread of ${nice(measure.key).toLowerCase()}`} column={measure.key} bins={30} height={220} />}
      <DataTable data={data} state={state} label="Rows that match" selectable />
    </div>
  );
}
// #endregion

export function DashboardLab() {
  return (
    <DataLab
      id="dashboard"
      wide
      title="A dashboard for any file"
      hint="Click a bar or a slice, choose a range on a chart, or filter the table: everything narrows together. Open your own CSV above and the same code picks columns for it."
    >
      {(data) => <Dashboard data={data} />}
    </DataLab>
  );
}
