import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { LineChart } from '@koiwu/react-hooklink-ui/charts';
import '@koiwu/react-hooklink-ui/charts.css'; // once, at the app's root

export default function Sales({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  return <LineChart data={data} label="Sales over time" x="date" y="amount" />;
}
