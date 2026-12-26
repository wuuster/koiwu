import { describeColumnsForModel } from '@koiwu/react-hooklink-ai/data';

// Text for a system prompt: names and types, so the headers leave your app.
export const columnsPrompt = describeColumnsForModel([{ key: 'amount', header: 'Amount', index: 0, type: 'decimal', scale: 2 }]);
