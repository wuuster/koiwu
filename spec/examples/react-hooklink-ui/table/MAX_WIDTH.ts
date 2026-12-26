import { MAX_WIDTH } from '@koiwu/react-hooklink-ui/table';

// Resizing a column stops at this many pixels.
export const widest = (width: number) => Math.min(MAX_WIDTH, width);
