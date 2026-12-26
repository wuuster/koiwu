import { useDataHistory, useDataSource } from '@koiwu/react-hooklink-data/react';

export default function EditCell({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files);
  const history = useDataHistory(data);
  return (
    <>
      <button type="button" disabled={history.busy} onClick={() => void history.apply([{ row: 0, column: 'customer', value: 'Ada' }])}>
        Rename the first customer
      </button>
      <button type="button" disabled={!history.canUndo} onClick={() => void history.undo()}>
        Undo
      </button>
    </>
  );
}
