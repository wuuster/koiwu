import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/table.css'; // once, at the app's root

export default function Orders({ files = null }: { files?: File[] | null }) {
  // A money column is decimal with its scale.
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  return <DataTable data={data} label="Orders" columns={{ amount: { header: 'Amount', align: 'end' } }} />;
}
