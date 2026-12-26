import { useDataSource, useDataSummaries } from '@koiwu/react-hooklink-data/react';

export default function Ranges({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files);
  const { stats } = useDataSummaries(data, ['date', 'amount']);
  return (
    <ul>
      {Object.entries(stats ?? {}).map(([column, s]) => (
        <li key={column}>
          {column}: {s.min} to {s.max}, {s.missing} missing
        </li>
      ))}
    </ul>
  );
}
