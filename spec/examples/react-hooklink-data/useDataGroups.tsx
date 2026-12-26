import { useDataGroups, useDataSource } from '@koiwu/react-hooklink-data/react';

export default function ByCustomer({ files = null }: { files?: File[] | null }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  const { groups } = useDataGroups(data, { groupBy: 'customer', measures: [{ column: 'amount', fn: 'sum' }], limit: 10 });
  return (
    <ul>
      {groups?.map((group) => (
        <li key={group.key}>
          {group.key}: {group.values[0]}
        </li>
      ))}
    </ul>
  );
}
