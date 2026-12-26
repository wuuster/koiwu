import { MIN_WIDTH } from '@koiwu/react-hooklink-ui/table';

// Resizing a column stops at this many pixels.
export const narrowest = (width: number) => Math.max(MIN_WIDTH, width);
