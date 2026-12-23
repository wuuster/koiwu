import { useState } from 'react';
import { SalesChat } from './SalesChat';

export function App() {
  const [file, setFile] = useState<File | null>(null);
  return (
    <>
      <label>
        CSV file <input type="file" accept=".csv" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
      </label>
      {file && <SalesChat file={file} />}
    </>
  );
}
