import { DataError, createInlineSource } from '@koiwu/react-hooklink-data/engine';

export async function check(csv: string) {
  const source = createInlineSource([new Blob([csv])]);
  try {
    await source.getRows({}, { offset: 0, limit: 1 });
    return null;
  } catch (error) {
    if (error instanceof DataError) return { code: error.code, message: error.message };
    throw error;
  }
}
