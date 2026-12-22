import { useDataSource, useDataViewState } from '@koiwu/react-hooklink-data/react';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';

export function LargestPayments({ files }: { files: File[] }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  const state = useDataViewState({
    pageSize: 20,
    sort: [{ column: 'amount', direction: 'desc' }],
    filters: [{ column: 'amount', op: 'gte', value: '1000.00' }],
  });
  return <DataTable data={data} state={state} label="Largest payments" />;
}
