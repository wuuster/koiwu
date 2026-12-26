import { useState } from 'react';
import type { Column, Filter } from '@koiwu/react-hooklink-data';
import { ColumnFilter } from '@koiwu/react-hooklink-ui/table';
import '@koiwu/react-hooklink-ui/table.css'; // once, at the app's root

const amount: Column = { key: 'amount', header: 'Amount', index: 0, type: 'decimal', scale: 2 };

export default function AmountFilter() {
  const [filter, setFilter] = useState<Filter>();
  return <ColumnFilter column={amount} filter={filter} onChange={(next) => setFilter(next ? { ...next, column: amount.key } : undefined)} />;
}
