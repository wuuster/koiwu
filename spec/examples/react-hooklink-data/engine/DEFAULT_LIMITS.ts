import { DEFAULT_LIMITS, createInlineSource } from '@koiwu/react-hooklink-data/engine';

// Tighter limits for files from strangers.
export const openUpload = (file: Blob) =>
  createInlineSource([file], { limits: { maxColumns: Math.min(50, DEFAULT_LIMITS.maxColumns), maxRecordBytes: 64 * 1024 } });
