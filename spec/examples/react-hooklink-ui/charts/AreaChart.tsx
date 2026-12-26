import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { AreaChart } from '@koiwu/react-hooklink-ui/charts';
import '@koiwu/react-hooklink-ui/charts.css'; // once, at the app's root

export default function SalesArea({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  return <AreaChart data={data} label="Sales over time" x="date" y="amount" />;
}
