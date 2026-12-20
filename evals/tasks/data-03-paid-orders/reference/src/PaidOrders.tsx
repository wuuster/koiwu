import { useDataSource, useDataSummary } from '@koiwu/react-hooklink-data/react';

const paidOnly = { filters: [{ column: 'paid', op: 'isTrue' as const }] };

export function PaidOrders({ files }: { files: File[] }) {
  const data = useDataSource(files, { columns: { paid: 'boolean', amount: { type: 'decimal', scale: 2 } } });
  const { stats } = useDataSummary(data, 'amount', paidOnly);
  const ready = data.snapshot.status === 'ready' && stats;
  return (
    <>
      <p data-testid="summary">{ready ? `${stats.count + stats.missing + stats.invalid} paid of ${data.snapshot.rowCount} orders` : ''}</p>
      <p data-testid="paid-total">{ready ? stats.sum : ''}</p>
    </>
  );
}
