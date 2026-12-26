import { useDataViewState, useSavedView } from '@koiwu/react-hooklink-data/react';

export default function SaveFilters() {
  const state = useDataViewState();
  // Filters are written to storage, so keep columns that hold personal data out of them.
  const saved = useSavedView(state, { key: 'payments-view', filterColumns: ['status'], search: false });
  return (
    <>
      <button type="button" onClick={saved.save}>
        Save view
      </button>
      <button type="button" onClick={saved.clear} disabled={!saved.saved}>
        Forget it
      </button>
    </>
  );
}
