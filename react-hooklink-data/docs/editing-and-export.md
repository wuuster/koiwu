<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Editing and export

## Editing

```tsx
import { DataError } from '@koiwu/react-hooklink-data';
import { useDataHistory, useDataSource, useDataView } from '@koiwu/react-hooklink-data/react';

export function Rename({ files }: { files: File[] }) {
  const data = useDataSource(files);
  const history = useDataHistory(data);
  const view = useDataView(data, {}, { offset: 0, limit: 20 });
  const first = view.rows[0];

  async function rename(value: string) {
    if (!first) return;
    try {
      // `expected` is what the editor showed. If the cell has changed since, the edit is refused.
      await history.apply([{ row: first.row, column: view.columns[0]!, value, expected: first.cells[0] }]);
    } catch (error) {
      if (error instanceof DataError && error.code === 'stale') return;
      throw error;
    }
  }

  return (
    <div>
      <button type="button" onClick={() => void rename('Edited')}>
        Edit the first cell
      </button>
      <button type="button" disabled={!history.canUndo} onClick={() => void history.undo()}>
        Undo
      </button>
      <button type="button" disabled={!history.canRedo} onClick={() => void history.redo()}>
        Redo
      </button>
      <p>{history.count} edits</p>
    </div>
  );
}
```

- Edits are text, and are applied all at once or not at all. A bad edit (a row that does not exist, a column that is
  not stored in the file, an `expected` that no longer matches) throws a `DataError` with code `invalid-edit` or
  `stale` and changes nothing.
- One call is one undo step, so 10,000 edits made together undo together.
- Edited rows list the changed positions in `DataRow.edited`. Sorts, filters, summaries and exports all see the edits.
- `useDataView` reloads when an edit lands. Pass `revision` in the options to `apply` to refuse edits made against a
  view that has since changed.
- Edits are lost when the source is disposed. Export, or keep your own copy, before you close it.

## Export

```tsx
import type { DataSource, Query } from '@koiwu/react-hooklink-data';

export async function downloadCsv(source: DataSource, query: Query) {
  const stream = source.export?.(query, { format: 'csv' });
  if (!stream) return;
  const blob = await new Response(stream).blob();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'export.csv';
  link.click();
  URL.revokeObjectURL(link.href);
}
```

The export is a `ReadableStream`: it writes the rows the query matches, in the query's order, with edits applied, and
never holds the whole result. The example collects it into a `Blob`, which does hold it; to write straight to disk
where the browser allows it, pass the stream to a file you opened with `showSaveFilePicker`.

`mode: 'safe'` (the default) is made for spreadsheets: it quotes every field and puts `'` in front of any text that
begins with `=`, `+`, `-`, `@`, a tab or a line break (or their full-width forms), so a value cannot run as a formula.
A plain number such as `-5` is left alone. `mode: 'raw'` writes values exactly as they are. CSV uses CRLF line endings and, in safe mode, a byte order mark so spreadsheets read it as
UTF-8. `format: 'json'` writes an array of objects.

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function useDataHistory(data: UseDataSource): UseDataHistory

interface UseDataSource {
    /** The source to read from, or null before any files are given. */
    source: DataSource | null;
    snapshot: Snapshot;
    /** True while a new source is opening and the previous one is still shown. */
    switching: boolean;
}

interface UseDataHistory {
    /** Edits made and not undone. */
    count: number;
    canUndo: boolean;
    canRedo: boolean;
    /** An edit, undo or redo is on its way. */
    busy: boolean;
    apply(patches: Patch[], options?: {
        revision?: number;
    }): Promise<EditResult>;
    undo(): Promise<EditResult>;
    redo(): Promise<EditResult>;
}

interface DataSource {
    readonly capabilities: DataSourceCapabilities;
    subscribe(listener: () => void): () => void;
    getSnapshot(): Snapshot;
    getRows(query: Query, range: {
        offset: number;
        limit: number;
        columns?: string[];
    }, options?: RequestOptions): Promise<Rows>;
    stats?(column: string, query: Query, options?: RequestOptions & {
        unique?: boolean;
    }): Promise<Stats & {
        revision: number;
    }>;
    aggregate?(spec: AggregateSpec, query: Query, options?: RequestOptions): Promise<{
        revision: number;
        groups: AggregateRow[];
        truncated: boolean;
    }>;
    /** Reduces the rows a query matches to the numbers a chart draws: downsampled series, bins, a sample, candles. */
    chart?(spec: ChartSpec, query: Query, options?: RequestOptions): Promise<ChartResult>;
    edit?: {
        apply(patches: Patch[], options?: {
            revision?: number;
        }): Promise<EditResult>;
        undo(): Promise<EditResult>;
        redo(): Promise<EditResult>;
    };
    export?(query: Query, options?: ExportOptions): ReadableStream<Uint8Array>;
    /** Sets the type of a column. Rows are re-read lazily. */
    setColumnType?(column: string, spec: ColumnSpec | ColumnType): Promise<void>;
    dispose(): void;
}

interface Snapshot {
    status: Status;
    /** Counts up whenever what the rows show could change: opening, edits, undo and redo. */
    revision: number;
    columns: Column[];
    /** Rows in the source, before any filter. While opening it is a lower bound. */
    rowCount: number;
    /** 0 to 1 while opening. */
    progress: number;
    files: FileSummary[];
    issues: Issues;
    /** True when some records were left out, or the file was cut short. The table is not the whole file. */
    incomplete: boolean;
    error: ErrorInfo | null;
    /** Memory the engine has counted against its budget, its highest value, and the budget. */
    memory: {
        used: number;
        peak: number;
        limit: number;
    };
    edits: {
        count: number;
        canUndo: boolean;
        canRedo: boolean;
    };
    /** Columns whose values have warnings (dates in a clock change, for example). */
    warnings: Record<string, number>;
    /** How many times the worker was ended and replaced (it crashed, or did not stop when asked). */
    restarts?: number;
}

interface Patch {
    /** `DataRow.row`. */
    row: number;
    column: string;
    value: string;
    /** What the editor showed. When given and the cell has changed since, the edit is refused as stale. */
    expected?: string;
}

interface EditResult {
    revision: number;
    applied: number;
}
```
