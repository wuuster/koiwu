import { MemoryBudgetError, createInlineSource } from '@koiwu/react-hooklink-data/engine';

export async function open(file: Blob) {
  const source = createInlineSource([file], { memoryBudget: 64 * 1024 * 1024 });
  try {
    return await source.getRows({}, { offset: 0, limit: 20 });
  } catch (error) {
    if (error instanceof MemoryBudgetError) return 'This file is too large.';
    throw error;
  }
}
