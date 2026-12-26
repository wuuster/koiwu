import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { Sparkline } from '@koiwu/react-hooklink-ui/charts';
import '@koiwu/react-hooklink-ui/charts.css'; // once, at the app's root

export default function Trend({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  return <Sparkline data={data} label="Sales trend" x="date" y="amount" />;
}
