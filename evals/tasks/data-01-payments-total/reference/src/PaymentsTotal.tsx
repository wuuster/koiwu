import { useDataSource, useDataSummary } from '@koiwu/react-hooklink-data/react';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';

export function PaymentsTotal({ files }: { files: File[] }) {
  // Declare the scale: inferred from the first rows, a file whose later rows have more places would lose them.
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 4 } } });
  const { stats } = useDataSummary(data, 'amount');
  return (
    <>
      <p data-testid="total">{stats?.sum ?? ''}</p>
      <DataTable data={data} label="Payments" />
    </>
  );
}
