import { DataError, createDataSource } from '@koiwu/react-hooklink-data';

export async function countRows(files: File[]) {
  const source = createDataSource(files);
  try {
    return (await source.getRows({}, { offset: 0, limit: 1 })).total;
  } catch (error) {
    if (error instanceof DataError) console.error(error.code, error.file, error.row, error.column);
    throw error;
  }
}
