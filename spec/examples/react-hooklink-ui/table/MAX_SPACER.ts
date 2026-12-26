import { MAX_SPACER } from '@koiwu/react-hooklink-ui/table';

// The tallest the scrolled area gets, in pixels: beyond it, rows are scaled into the scrollbar.
export const needsScaling = (rows: number, rowHeight: number) => rows * rowHeight > MAX_SPACER;
