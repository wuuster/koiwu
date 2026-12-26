import { MemoryBudgetError, createDataSource } from '@koiwu/react-hooklink-data';

export async function open(files: File[]) {
  const source = createDataSource(files, { memoryBudget: 256 * 1024 * 1024 });
  try {
    return await source.getRows({}, { offset: 0, limit: 20 });
  } catch (error) {
    if (error instanceof MemoryBudgetError) return 'These files are too large to open here.';
    throw error;
  }
}
