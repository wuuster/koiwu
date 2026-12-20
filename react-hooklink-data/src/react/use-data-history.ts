import { useCallback, useState } from 'react';
import { DataError } from '../engine/errors';
import type { UseDataSource } from './use-data-source';
import type { DataSource, EditResult, Patch } from '../types';

export interface UseDataHistory {
  /** Edits made and not undone. */
  count: number;
  canUndo: boolean;
  canRedo: boolean;
  /** An edit, undo or redo is on its way. */
  busy: boolean;
  apply(patches: Patch[], options?: { revision?: number }): Promise<EditResult>;
  undo(): Promise<EditResult>;
  redo(): Promise<EditResult>;
}

/**
 * Editing and its undo history. The file is never changed: edits are an overlay on the engine's side, and
 * `useDataView` reloads when one lands. Each call returns the engine's answer (including cells it refused, with
 * the reason) and rejects only when the call itself failed.
 *
 * @see node_modules/@koiwu/react-hooklink-data/docs/editing-and-export.md
 */
export function useDataHistory(data: UseDataSource): UseDataHistory {
  const { source, snapshot } = data;
  const [busy, setBusy] = useState(0);
  const run = useCallback(
    async (call: (edit: NonNullable<DataSource['edit']>) => Promise<EditResult>) => {
      if (!source?.edit) throw new DataError('unsupported', 'this data source cannot be edited');
      setBusy((n) => n + 1);
      try {
        return await call(source.edit);
      } finally {
        setBusy((n) => n - 1);
      }
    },
    [source],
  );
  const apply = useCallback((patches: Patch[], options?: { revision?: number }) => run((edit) => edit.apply(patches, options)), [run]);
  const undo = useCallback(() => run((edit) => edit.undo()), [run]);
  const redo = useCallback(() => run((edit) => edit.redo()), [run]);
  return { count: snapshot.edits.count, canUndo: snapshot.edits.canUndo, canRedo: snapshot.edits.canRedo, busy: busy > 0, apply, undo, redo };
}
