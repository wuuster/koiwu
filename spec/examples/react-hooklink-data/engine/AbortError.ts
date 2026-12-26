import { AbortError, createInlineSource } from '@koiwu/react-hooklink-data/engine';

export async function sum(csv: string, signal: AbortSignal) {
  const source = createInlineSource([new Blob([csv])]);
  try {
    return (await source.stats('amount', {}, { signal })).sum;
  } catch (error) {
    if (error instanceof AbortError) return null;
    throw error;
  }
}
