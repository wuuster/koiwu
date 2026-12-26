import { useDataSource, useDataView, useDataViewState } from '@koiwu/react-hooklink-data/react';

export default function SearchableRows({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files);
  const state = useDataViewState({ pageSize: 25 });
  const view = useDataView(data, state.query, { offset: state.offset, limit: state.pageSize });
  return (
    <>
      <input type="search" aria-label="Search rows" onChange={(e) => state.setSearch(e.target.value)} />
      <button type="button" onClick={() => state.setPage(state.page + 1)} disabled={state.offset + state.pageSize >= view.total}>
        Next page
      </button>
      <p>{view.total} rows match</p>
    </>
  );
}
