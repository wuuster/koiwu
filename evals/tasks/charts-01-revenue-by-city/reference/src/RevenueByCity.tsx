import { useDataSource, useDataViewState } from '@koiwu/react-hooklink-data/react';
import { BarChart } from '@koiwu/react-hooklink-ui/charts';
import '@koiwu/react-hooklink-ui/charts.css';

export function RevenueByCity({ files }: { files: File[] }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  const state = useDataViewState();
  return <BarChart data={data} state={state} label="Revenue by city" groupBy="city" measures={[{ column: 'amount', fn: 'sum' }]} />;
}
