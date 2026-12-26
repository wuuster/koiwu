import { AbortError, createDataSource } from '@koiwu/react-hooklink-data';

export async function search(files: File[], text: string, signal: AbortSignal) {
  const source = createDataSource(files);
  try {
    return await source.getRows({ search: text }, { offset: 0, limit: 20 }, { signal });
  } catch (error) {
    // The signal ended the work: nothing to report.
    if (error instanceof AbortError) return null;
    throw error;
  }
}
