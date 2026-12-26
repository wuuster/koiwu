import { useChartDataSet, useDataSource } from '@koiwu/react-hooklink-data/react';

export default function TwoCharts({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files);
  // Both are computed from the same revision of the data, so they never disagree.
  const { charts } = useChartDataSet(data, [
    { kind: 'histogram', column: 'amount', bins: 20 },
    { kind: 'scatter', x: 'quantity', y: 'amount' },
  ]);
  return <p>{charts?.length ?? 0} charts ready</p>;
}
