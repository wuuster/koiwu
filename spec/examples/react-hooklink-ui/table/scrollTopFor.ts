import { scrollTopFor } from '@koiwu/react-hooklink-ui/table';

const geometry = { total: 1_000_000, rowHeight: 36, body: 400, header: 40 };

// Where to scroll so that row 5000 is at the top.
export const top = scrollTopFor(5000, geometry);
