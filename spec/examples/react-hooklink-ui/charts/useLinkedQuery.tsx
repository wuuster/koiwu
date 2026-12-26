import { useDataSource, useDataView, useDataViewState } from '@koiwu/react-hooklink-data/react';
import { useLinkedQuery } from '@koiwu/react-hooklink-ui/charts';

export default function RowsBesideAChart({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files);
  const state = useDataViewState();
  // Every filter in the shared state except the chart's own, on "region".
  const query = useLinkedQuery(state, ['region']);
  const { total } = useDataView(data, query, { offset: 0, limit: 1 });
  return <p>{total} rows match the other filters</p>;
}
