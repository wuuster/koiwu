import { useDataSource, useDataSummary } from '@koiwu/react-hooklink-data/react';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';

// The trap: no scale, so it is taken from the first rows (two places) and the later four-place rows are invalid.
export function PaymentsTotal({ files }: { files: File[] }) {
  const data = useDataSource(files, { columns: { amount: 'decimal' } });
  const { stats } = useDataSummary(data, 'amount');
  return (
    <>
      <p data-testid="total">{stats?.sum ?? ''}</p>
      <DataTable data={data} label="Payments" />
    </>
  );
}
