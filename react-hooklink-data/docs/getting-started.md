<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Getting started

Open CSV, TSV, NDJSON and JSON files of 100 MB or more in the browser, then sort, filter, summarise, edit and export
them without freezing the page. The work happens in a Web Worker; React hooks give you one page of rows at a time.
Made to sit under the table and charts in the Hooklink 1.2 components, and useful without them.

Live examples and API reference: https://hooklink.github.io/

- **Big files stay on disk.** The worker reads the file in pieces and keeps only where each record starts. It decodes
  the rows you ask for, and builds a typed column (to sort, filter or sum) only when something needs it.
- **Nothing is rounded.** Every cell is the text that was in the file. A `decimal` column sorts, filters and sums
  exactly, up to 38 digits, so `9007199254740993.0001` stays `9007199254740993.0001`.
- **Your file is never changed.** Edits are an overlay with undo and redo. Export writes a new file, streamed.
- **Refuses instead of crashing.** Everything the engine builds is counted against a memory budget, and a request that
  would go over it is refused with an error before anything is allocated.
- **No dependencies.** React is an optional peer (18 or 19); the engine does not use it. ES modules only.

## Install

```bash
npm install @koiwu/react-hooklink-data
```

Import only what you use. Hooklink is ES modules with `"sideEffects": false`, so bundlers drop the rest.

For AI features (questions about data, streamed text for screen readers, tool approval) see `@koiwu/react-hooklink-ai`; `npx -p @koiwu/react-hooklink-ai hooklink-mcp` serves these docs over MCP.

The page starts the worker with `new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })`, so it needs a
bundler that understands that form. It is tested with Vite, built and previewed, in Chromium, Firefox and WebKit.
It also works in a production build of Next.js 16.5 with Turbopack and with webpack, tried by hand in Chromium. [docs/worker-setup.md](worker-setup.md) has the setup for Vite, Next.js, tests and server rendering.

### With a coding agent

If a coding agent works in your app, add this line to your app's own `AGENTS.md` (or `CLAUDE.md`), so it reads Hooklink's docs before it uses the packages:

```markdown
This app uses Hooklink. Before you use `@koiwu/react-hooklink`, `@koiwu/react-hooklink-ui`, `@koiwu/react-hooklink-data` or `@koiwu/react-hooklink-ai`, read the `AGENTS.md` in that package (`node_modules/@koiwu/<package>/AGENTS.md`).
```

In the 1.3 evals, Claude Code with this line opened the docs more often and spent 12 to 15% less per task than without the docs. With the bundled docs alone, the saving was within noise. The numbers are in [the 1.3 eval results](https://github.com/wuuster/koiwu/blob/master/evals/history/1.3.md).

## Quick start

```tsx
import { useState } from 'react';
import { useDataSource, useDataView, useDataViewState } from '@koiwu/react-hooklink-data/react';

export function FileTable() {
  const [files, setFiles] = useState<File[]>([]);
  const data = useDataSource(files);
  const state = useDataViewState({ pageSize: 50 });
  const view = useDataView(data, state.query, { offset: state.offset, limit: state.pageSize });
  const { status, progress, error } = data.snapshot;

  return (
    <div>
      <input
        type="file"
        multiple
        accept=".csv,.tsv,.json,.ndjson,.jsonl"
        aria-label="Choose files"
        onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
      />
      {status === 'opening' && <p role="status">Reading {Math.round(progress * 100)}%</p>}
      {status === 'error' && <p role="alert">{error?.message}</p>}
      <table>
        <thead>
          <tr>
            {view.columns.map((key) => (
              <th key={key}>
                <button type="button" onClick={() => state.toggleSort(key)}>
                  {key}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {view.rows.map((row) => (
            <tr key={row.id}>
              {row.cells.map((cell, index) => (
                <td key={index}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" disabled={state.page === 0} onClick={() => state.setPage(state.page - 1)}>
        Previous
      </button>
      <button type="button" disabled={state.page + 1 >= state.pageCount(view.total)} onClick={() => state.setPage(state.page + 1)}>
        Next
      </button>
      <p>{view.total.toLocaleString()} rows</p>
    </div>
  );
}
```

While the file is still being read, `view.partial` is true and the rows come from the start of the file, so the first
page appears at once. When indexing finishes the rows are asked for again.

Pass the same `File` objects on each render (keep them in state, as above). A new array holding the same files does not
reopen anything, but a freshly made `File` does.
