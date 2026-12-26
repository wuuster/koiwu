import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { ScatterChart } from '@koiwu/react-hooklink-ui/charts';
import '@koiwu/react-hooklink-ui/charts.css'; // once, at the app's root

export default function PriceAndQuantity({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  return <ScatterChart data={data} label="Price against quantity" x="quantity" y="amount" />;
}
