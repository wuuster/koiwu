import type { Column } from '@koiwu/react-hooklink-data';
import { resolveColumns } from '@koiwu/react-hooklink-ui/table';

const columns: Column[] = [
  { key: 'id', header: 'ID', index: 0, type: 'text' },
  { key: 'amount', header: 'Amount', index: 1, type: 'decimal', scale: 2 },
];

// The columns a table with this state shows, in order, with their widths.
export const shown = resolveColumns(columns, { hidden: ['id'] });
