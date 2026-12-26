import { DataQueryError, validateQuery } from '@koiwu/react-hooklink-ai/data';
import type { Column } from '@koiwu/react-hooklink-data';

// What a model sends back is untrusted: check it before it runs.
export function checkedQuery(input: unknown, columns: Column[]) {
  try {
    return validateQuery(input, columns);
  } catch (error) {
    if (error instanceof DataQueryError) return null;
    throw error;
  }
}
