<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Without React, and in tests

## Without React, and in tests

```tsx
import { createInlineSource } from '@koiwu/react-hooklink-data/engine';

export async function firstCity() {
  const source = createInlineSource([new File(['id,city\n1,Osaka\n2,Lima\n'], 'cities.csv')]);
  await new Promise<void>((resolve) => {
    const stop = source.subscribe(() => {
      if (source.getSnapshot().status === 'ready') {
        stop();
        resolve();
      }
    });
  });
  const { rows } = await source.getRows({ sort: [{ column: 'city' }] }, { offset: 0, limit: 1 });
  source.dispose();
  return rows[0]?.cells[1];
}
```

The hooks accept your own source: pass `create` to `useDataSource` (`createInlineSource` for a test, or a function that
returns anything implementing `DataSource`, such as a client for a server).

## Signatures

Every prop, option and return value of what is on this page, from `spec.json`.

```ts
function createInlineSource(files: Array<Blob & {
    name?: string;
}>, options?: OpenOptions): Engine

interface OpenOptions {
    /** Override what the file name and first bytes say. */
    format?: Format;
    /** Default: found from the first rows. */
    delimiter?: string;
    /** Whether the first row of a CSV is the header. Default true. */
    header?: boolean;
    /** Types by column key or by header. */
    columns?: Record<string, ColumnSpec | ColumnType>;
    /** Several files: `separate` is the hook's job (one source each); `append` joins them as one table. */
    append?: boolean;
    /** A column whose text identifies a row. Default: file and record number. */
    idColumn?: string;
    /** Derived data above this many bytes is refused, not allocated. Default 256 MB. */
    memoryBudget?: number;
    limits?: Partial<Limits>;
    /** For `suggestion`s, and the scale of a `decimal` column declared without one: how many rows to look at. Default 1,000. */
    sampleRows?: number;
    /** Most edits kept for undo, in bytes. Default 32 MB. */
    historyBytes?: number;
}

type Format = 'csv' | 'tsv' | 'ndjson' | 'json'

interface ColumnSpec {
    type?: ColumnType;
    /**
     * Decimal places of a `decimal` column. Values with more places are invalid. When left out, the most places in the first rows
     * (`sampleRows`), never fewer than 2 and never more than 20, which leaves room for 18 whole digits in later rows.
     */
    scale?: number;
    /** For dates without an offset: flag times that do not exist (clocks going forward) or happen twice. */
    timeZone?: string;
    /** Text that means true or false in a `boolean` column, ignoring case. Default: true/yes/1 and false/no/0. */
    trueValues?: string[];
    falseValues?: string[];
}

type ColumnType = 'text' | 'number' | 'integer' | 'decimal' | 'boolean' | 'date'

interface Limits {
    /** The longest record, in bytes. */
    maxRecordBytes: number;
    maxColumns: number;
    /** How deeply JSON may nest. */
    maxJsonDepth: number;
    /** Digits in one number. Decimal arithmetic itself stops at 38. */
    maxNumberDigits: number;
    /** Problems kept in detail. All of them are counted. */
    maxStoredIssues: number;
    /** Reading stops when more than half of this many first records are rejected. */
    notCsvSample: number;
}
```
