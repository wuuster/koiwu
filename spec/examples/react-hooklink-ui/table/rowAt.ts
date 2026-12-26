import { rowAt } from '@koiwu/react-hooklink-ui/table';

const geometry = { total: 1_000_000, rowHeight: 36, body: 400, header: 40 };

// The first row in view when the table is scrolled 3600 pixels down.
export const firstShown = rowAt(3600, geometry).first;
