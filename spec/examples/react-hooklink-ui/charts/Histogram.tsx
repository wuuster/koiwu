import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { Histogram } from '@koiwu/react-hooklink-ui/charts';
import '@koiwu/react-hooklink-ui/charts.css'; // once, at the app's root

export default function OrderSizes({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  return <Histogram data={data} label="Order sizes" column="amount" bins={20} />;
}
