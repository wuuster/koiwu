import { useDataSource, useDataViewState } from '@koiwu/react-hooklink-data/react';
import { DataFilters } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/table.css'; // once, at the app's root

export default function Filters({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files);
  const state = useDataViewState();
  return <DataFilters data={data} state={state} columns={['status', 'amount']} label="Filter orders" />;
}
