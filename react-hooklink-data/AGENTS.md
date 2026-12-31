# @koiwu/react-hooklink-data: notes for coding agents

Opens CSV, TSV, NDJSON and JSON files of 100 MB or more in the browser and sorts, filters, summarises, edits and exports them in a Web Worker. Use it instead of `FileReader`, `file.text()` or `split('\n')`, and instead of summing amounts with `Number`.

See [worker setup](docs/worker-setup.md). With `@koiwu/react-hooklink-ui` installed, use its `docs/browse.md` for CSV search or `docs/linked-view.md` for shared filters and exact totals. For one export, use `get_signature` or search [docs/api.md](docs/api.md) by name and follow only its referenced types and shared props.

## Imports

| Import | What it holds |
|---|---|
| `@koiwu/react-hooklink-data/react` | The hooks. |
| `@koiwu/react-hooklink-data` | `createDataSource`, the types, `DataError`. |
| `@koiwu/react-hooklink-data/engine` | `createInlineSource`: the engine in the calling thread, for tests and Node. |

Import only what you use. ES modules only; with Vite there is nothing to configure for the worker.

```tsx
import { useDataSource, useDataSummary } from '@koiwu/react-hooklink-data/react';

export function Total({ files }: { files: File[] }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  const { stats } = useDataSummary(data, 'amount');
  return <p>{data.snapshot.status === 'ready' && stats ? stats.sum : 'Reading…'}</p>;
}
```

## How it behaves

- `data.snapshot` has `status` (`'idle' | 'opening' | 'ready' | 'error'`), `progress`, `rowCount`, `columns` (a `key` is normally the header), `issues`, `incomplete` and `error`. While opening, rows come from the start of the file and counts are not final.
- Every cell is the file's text. Sums, means, lows and highs are text too, exact for `decimal` and `integer` (`"9007199254740993.07"`): show them as they are.
- Search keeps rows where any column, or any of `searchColumns`, contains the text, ignoring case. Named text columns can preload. Other searches reuse folded text while memory allows.
- `useDataGroups(data, { groupBy, measures, limit, order: 'value' | 'key' }, query)` gives `{ key, count, values }` for each group. A row with no value has key `''`; `order: 'key'` puts it last.
- Edit with `useDataHistory(data).apply([{ row, column, value }])`; `undo` and `redo` follow. Export with `data.source.export?.(query, { format: 'csv' })`, a `ReadableStream`: `await new Response(stream).blob()` to save it.
- Rows cannot be added to an open source. To show or add rows you hold, write them as a CSV or NDJSON `File` and pass that.
- A new set of `File` objects reopens the source, so keep them in state.

## Rules that prevent wrong results

1. **Declare column types**: every column starts as `text`, so `1000.00` sorts before `999.99`. `columns: { amount: { type: 'decimal', scale: 2 }, paid: 'boolean', placed: 'date' }`.
2. **Declare `scale` on every `decimal`.** Otherwise it comes from the first 1,000 rows, and a later value with more places is `invalid` and left out of the sum.
3. **Only `decimal` and `integer` sums are exact.** `number` is floating point.
4. **Check what was left out**: `stats.invalid`, `stats.missing`, `snapshot.incomplete`, `snapshot.issues`.
5. **Filter and sort in the engine** (`useDataViewState` or a `query`), not by loading rows into React. A filter is `{ column, op, value }`; `op` is such as `contains`, `gte`, `between`, `in`, `isTrue` or `isMissing` (add `as const` when declared outside the call). `searchColumns` keeps sensitive columns out of search.
6. An error carries a `code`; `aborted` is not a failure.

## In tests

For tests without a worker, pass `{ create: createInlineSource }` from `@koiwu/react-hooklink-data/engine`. See the data package’s `docs/worker-setup.md` for test File support.
