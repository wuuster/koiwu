# Linked table, chart and exact total

Pass a CSV with headers `category,amount` and two-place USD amounts. Keep the same File object until the user replaces it. The view unmounts while a replacement opens, so even another file with the same name starts fresh. A controlled table takes its query from `state` and ignores `initialState`.

```tsx
import { useDataSource, useDataSummary, useDataViewState, type UseDataSource } from '@koiwu/react-hooklink-data/react';
import { BarChart } from '@koiwu/react-hooklink-ui/charts';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';
import '@koiwu/react-hooklink-ui/charts.css';

export function Report({ file }: { file: File }) {
  const data = useDataSource([file], { columns: { amount: { type: 'decimal', scale: 2 } } });
  if (data.switching || data.snapshot.status === 'opening') return <p role="status">Opening…</p>;
  if (data.snapshot.error) return <p role="alert">{data.snapshot.error.message}</p>;
  if (data.snapshot.incomplete) return <p role="alert">Check rejected records before reporting.</p>;
  return <Results data={data} />;
}

const options = { searchColumns: ['category'], sort: [{ column: 'category' }] };
const usd = (text: string) => /^-?\d+(\.\d{1,2})?$/.test(text) ? 'USD ' + text : '—';

function Results({ data }: { data: UseDataSource }) {
  const state = useDataViewState(options);
  const { stats, loading, stale, error } = useDataSummary(data, 'amount', state.query);
  return <>
    <button type="button" onClick={state.reset}>Reset view</button>
    {error ? <p role="alert">{error.message}</p> :
      <output>{loading || stale ? 'Updating…' : stats?.invalid || stats?.missing
        ? 'Check invalid or missing amounts' : usd(stats?.sum ?? '')}</output>}
    <BarChart data={data} state={state} label="Top categories" groupBy="category"
      measures={[{ column: 'amount', fn: 'sum' }]} sort="value" limit={10} format={usd} />
    <DataTable data={data} state={state} label="Transactions"
      columns={{ amount: { render: usd } }} />
  </>;
}
```

The chart ignores its own category filter so other categories remain selectable. The total follows the table query across all pages. The chart limit only affects displayed groups. Keep options stable and reset from an event to avoid an effect that resets on each render.

Use bar or donut charts for exact decimal labels. Line, histogram and candlestick charts use numbers and can lose precision. Keep original text for display and accounting.
