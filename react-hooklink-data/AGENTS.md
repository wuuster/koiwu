# @koiwu/react-hooklink-data: notes for coding agents

Opens CSV, TSV, NDJSON and JSON files of 100 MB or more in the browser and sorts, filters, summarises, edits and exports them without freezing the page. The engine runs in a Web Worker and keeps every cell as the text in the file; typed columns (exact decimals and integers) are built only when something needs them. React hooks give you a page of rows, a summary or chart data at a time. Use it instead of reading a file with `FileReader`, `file.text()` or `split('\n')`, and instead of summing amounts with `Number`.

These files ship with the package and describe the installed version, in `node_modules/@koiwu/react-hooklink-data/`:

- `docs/index.md`: every page, one line each.
- `docs/getting-started.md`, `docs/worker-setup.md` (Vite, tests, server rendering), `docs/column-types.md`, `docs/queries.md` (sort, filter, search, selection, summaries), `docs/chart-data.md`, `docs/editing-and-export.md`, `docs/data-engine.md`, `docs/testing.md`.
- `dist/index.d.ts`, `dist/react.d.ts`, `dist/engine.d.ts`: every export, with doc comments.

To show the rows, use `DataTable` from `@koiwu/react-hooklink-ui/table`; for charts, `@koiwu/react-hooklink-ui/charts`. That package has its own `AGENTS.md`.

Import only what you use. Hooklink is ES modules with `"sideEffects": false`, so bundlers drop the rest.

For AI features (questions about data, streamed text for screen readers, tool approval) see `@koiwu/react-hooklink-ai`; `npx -p @koiwu/react-hooklink-ai hooklink-mcp` serves these docs over MCP.

## Looking things up

If the Hooklink MCP server is connected, ask it before reading built files or whole docs folders: `get_signature` for
exact props and options, `get_page` for usage, `search_docs` for how pieces fit, `check_snippet` for known traps.
Skip what you already know. Without it, the docs pages and `docs/spec.json` hold the same.

## Imports

| Import | What it holds |
|---|---|
| `@koiwu/react-hooklink-data/react` | The hooks: `useDataSource`, `useDataView`, `useDataViewState`, `useDataSummary`, `useDataSummaries`, `useDataGroups`, `useChartData`, `useChartDataSet`, `useDataHistory`, `useSavedView`. |
| `@koiwu/react-hooklink-data` | `createDataSource` (starts the worker), the types, and the error classes (`DataError`). |
| `@koiwu/react-hooklink-data/engine` | `createInlineSource`: the same engine in the calling thread, for tests, Node scripts and small data. |

ES modules only. React 18 or 19, optional. With Vite there is nothing to configure: see `docs/worker-setup.md`.

```tsx
import { useDataSource, useDataSummary } from '@koiwu/react-hooklink-data/react';

export function Total({ files }: { files: File[] }) {
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  const { stats } = useDataSummary(data, 'amount');
  return <p>{data.snapshot.status === 'ready' && stats ? stats.sum : 'Reading…'}</p>;
}
```

## Rules that prevent wrong results

1. **Declare column types.** Every column starts as `text`; the engine suggests types (`snapshot.columns[i].suggestion`) but never applies one. Sorting `amount` as text puts `1000.00` before `999.99`. Pass `columns: { amount: { type: 'decimal', scale: 2 }, paid: 'boolean', placed: 'date' }`.
2. **Always declare `scale` on a `decimal` column.** Without one, the scale is taken from the most places in the first `sampleRows` rows (1,000 by default), between 2 and 20. If later rows have more places, they are `invalid`, are left out of sums, and the total looks plausible but is wrong. A value with more places than `scale` is invalid, never rounded.
3. **Sums are exact only for `decimal` and `integer`.** `number` sums are floating point. `stats.sum` is text, such as `"9007199254740993.07"`: show it as it is, never through `Number()`.
4. **Check what was left out.** `stats.invalid` and `stats.missing` count values that are not in the sum. `snapshot.incomplete` and `snapshot.issues` say which records could not be read, with the `line` of each CSV one.
5. **Keep the same `File` objects** between renders (in state). A new `File` reopens the source.
6. **Filter and sort in the engine**, with `useDataViewState({ sort, filters, search, searchColumns, tieBreak })` or a `query`, not by loading rows into React. Name `searchColumns` so that search does not match sensitive columns. A filter is `{ column, op, value }`: `op` is `gte`, `between`, `contains`, `in`, `isTrue`, `isMissing`, and more (`docs/queries.md`).
7. **Wait for `snapshot.status === 'ready'`** before treating counts as final. While a file is being read, `view.partial` is true and rows come from its start. `snapshot.rowCount` is the number of rows.
8. **Errors** carry a `code` (`memory`, `format`, `invalid-query`, `stale`, ...). `aborted` is not a failure.

## Check your work

- Type check with `strict`. Filters are typed: `op: 'isTrue'` needs `as const` when the object is declared outside the call.
- jsdom has no Web Worker. In tests pass `create: createInlineSource` (from `@koiwu/react-hooklink-data/engine`) to `useDataSource`, and make files with `File` from `node:buffer` if jsdom's `File` has no `stream()`. `docs/testing.md` shows a test without React.
- Compare totals against a `BigInt` sum of the scaled values, not a `Number` sum.
