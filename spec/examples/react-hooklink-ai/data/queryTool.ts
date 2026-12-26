import { queryTool } from '@koiwu/react-hooklink-ai/data';

// The tool to offer a model on your server. It holds the column names and types, never a value.
export const tool = queryTool([
  { key: 'customer', header: 'Customer', index: 0, type: 'text' },
  { key: 'amount', header: 'Amount', index: 1, type: 'decimal', scale: 2 },
]);
