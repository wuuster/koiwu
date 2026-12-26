import { useDataSource, useDataView } from '@koiwu/react-hooklink-data/react';

export default function FirstRows({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files);
  const view = useDataView(data, { sort: [{ column: 'date', direction: 'desc' }] }, { offset: 0, limit: 20 });
  if (view.error) return <p role="alert">{view.error.message}</p>;
  return (
    <table aria-label="Payments">
      <tbody>
        {view.rows.map((row) => (
          <tr key={row.id}>
            {row.cells.map((cell, i) => (
              <td key={view.columns[i]}>{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
