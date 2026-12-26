import { useChartData, useDataSource } from '@koiwu/react-hooklink-data/react';

export default function AmountsOverTime({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files);
  const { chart, loading } = useChartData(data, { kind: 'series', x: 'date', y: 'amount', buckets: 100 });
  if (chart?.kind !== 'series') return <p>{loading ? 'Loading' : 'No data'}</p>;
  return <p>{chart.points.length} points to draw</p>;
}
