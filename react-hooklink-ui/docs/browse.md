# Search a CSV file

The CSV needs headers `category` and `amount`. Keep the selected files in state. The hook opens a worker and disposes it on replacement or unmount. In Vite the worker needs no extra configuration.

```tsx
import { useState } from 'react';
import { useDataSource } from '@koiwu/react-hooklink-data/react';
import { FileDrop } from '@koiwu/react-hooklink-ui/forms';
import { DataTable } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';

export function Browse() {
  const [files, setFiles] = useState<File[]>([]);
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  return <>
    <FileDrop label="Transactions" accept=".csv" files={files} onFilesChange={setFiles} />
    {files.length > 0 && (data.switching || data.snapshot.status === 'opening'
      ? <p role="status">Reading transactions…</p>
      : data.snapshot.error
        ? <p role="alert">{data.snapshot.error.message}</p>
        : <DataTable data={data} label="Transactions" mode="pages"
            initialState={{ searchColumns: ['category', 'amount'], pageSize: 25,
              sort: [{ column: 'amount', direction: 'desc' }] }} />)}
  </>;
}
```

Use the toolbar to filter or search and the headers to sort. Omit `searchColumns` for all real columns. For shared filters, use [a controlled table and chart](linked-view.md).
