import { WorkerSource, createWorkerTransport } from '@koiwu/react-hooklink-data';

// A data source whose engine runs in a Web Worker. Most apps call createDataSource instead.
export async function firstPage(files: File[]) {
  const source = new WorkerSource(files, {}, createWorkerTransport, { maxRestarts: 1 });
  try {
    const page = await source.getRows({}, { offset: 0, limit: 10 });
    return page.rows;
  } finally {
    source.dispose();
  }
}
