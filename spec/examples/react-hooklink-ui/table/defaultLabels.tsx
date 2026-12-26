import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { DataTable, defaultLabels } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/table.css'; // once, at the app's root

// The words the table says, in English: replace the ones you need.
const labels = { ...defaultLabels, search: 'Search orders' };

export default function Orders({ files = null }: { files?: File[] | null }) {
  return <DataTable data={useDataSource(files)} label="Orders" labels={labels} />;
}
