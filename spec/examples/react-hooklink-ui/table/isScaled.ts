import { isScaled } from '@koiwu/react-hooklink-ui/table';

const geometry = { total: 1_000_000, rowHeight: 36, body: 400, header: 40 };

// True when there are too many rows for the scrollbar to move pixel by pixel.
export const scaled = isScaled(geometry);
