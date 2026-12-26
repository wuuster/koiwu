import { WorkerTerminatedError, createDataSource } from '@koiwu/react-hooklink-data';

export async function firstRows(files: File[]) {
  const source = createDataSource(files);
  try {
    return await source.getRows({}, { offset: 0, limit: 20 });
  } catch (error) {
    // The worker stopped, for example because the source was closed or the browser ended it.
    if (error instanceof WorkerTerminatedError) return null;
    throw error;
  }
}
