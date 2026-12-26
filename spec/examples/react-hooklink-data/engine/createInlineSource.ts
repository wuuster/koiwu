import { createInlineSource } from '@koiwu/react-hooklink-data/engine';

// No worker: the engine runs where it is called, such as a server or a test.
export async function total(csv: string) {
  const source = createInlineSource([new Blob([csv])], { columns: { amount: { type: 'decimal', scale: 2 } } });
  const stats = await source.stats('amount', {});
  source.dispose();
  return stats.sum;
}
