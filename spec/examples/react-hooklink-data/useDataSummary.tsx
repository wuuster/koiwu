import { useDataSource, useDataSummary } from '@koiwu/react-hooklink-data/react';

export default function Total({ files = null }: { files?: File[] | null }) {
  // A money column is decimal with its scale, so the sum is exact.
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  const { stats } = useDataSummary(data, 'amount');
  // Show the text the engine returns. Number(stats.sum) would round it.
  return <p>Total: {stats?.sum ?? '…'}</p>;
}
