import { DataQueryError, validateQuery } from '@koiwu/react-hooklink-ai/data';

export function reason(input: unknown) {
  try {
    validateQuery(input, []);
    return null;
  } catch (error) {
    if (error instanceof DataQueryError) return error.message;
    throw error;
  }
}
