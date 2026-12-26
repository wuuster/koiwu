import { Engine } from '@koiwu/react-hooklink-data/engine';

export async function countRows(csv: string) {
  const engine = new Engine();
  await engine.open([new Blob([csv])]);
  const page = await engine.getRows({}, { offset: 0, limit: 1 });
  engine.dispose();
  return page.total;
}
