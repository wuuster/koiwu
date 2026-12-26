import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { DonutChart } from '@koiwu/react-hooklink-ui/charts';
import '@koiwu/react-hooklink-ui/charts.css'; // once, at the app's root

export default function Channels({ files = null }: { files?: File[] | null }) {
  // A money column is decimal with its scale, so totals are exact.
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  return <DonutChart data={data} label="Share by channel" groupBy="channel" measure={{ column: 'amount', fn: 'sum' }} />;
}
