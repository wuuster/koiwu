import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { StatCard } from '@koiwu/react-hooklink-ui/charts';
import '@koiwu/react-hooklink-ui/charts.css'; // once, at the app's root

export default function Total({ files = null }: { files?: File[] | null }) {
  // A money column is decimal with its scale, so totals are exact.
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  return <StatCard data={data} title="Total sales" column="amount" fn="sum" />;
}
