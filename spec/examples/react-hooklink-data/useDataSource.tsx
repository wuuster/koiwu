import { useState } from 'react';
import { useDataSource } from '@koiwu/react-hooklink-data/react';

export default function OpenFile() {
  const [files, setFiles] = useState<File[] | null>(null);
  const data = useDataSource(files);
  return (
    <>
      <input type="file" accept=".csv,.json" aria-label="Data file" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
      <p>
        {data.snapshot.status}: {data.snapshot.rowCount} rows
      </p>
    </>
  );
}
