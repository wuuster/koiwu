<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# @koiwu/react-hooklink-data docs

> Open CSV, TSV, NDJSON and JSON files of 100 MB or more in the browser, with an engine in a Web Worker, exact decimals and React hooks.

These pages ship in the package, so they match the installed version. Paths are relative to `node_modules/@koiwu/react-hooklink-data/docs/`.

Search [api.md](api.md) for one export and its named types, or use `get_signature`.

## Start here

- [AGENTS.md](../AGENTS.md): read first. What the package is for, imports, rules that prevent wrong results, and how to check your work.
- [@koiwu/react-hooklink-data API](api.md): Search for the export name, then its named types.
- [Worker setup](worker-setup.md): The engine runs in a Web Worker, which `createDataSource` and `useDataSource` start with `new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })`.
- [Getting started](getting-started.md): What the package is, how to install it, and a table of a file in one component.

## Engine

- [The data engine](data-engine.md): How files are read, the entry points, formats and options, errors and memory, known limits and measured speed.
- [Column types](column-types.md): Every column starts as `text`.

## Reading data

- [Sorting, filtering, search, selection and summaries](queries.md): `useDataViewState` holds the query and the page, and `useDataView` asks the source for it.
- [Chart data](chart-data.md): `source.chart(spec, query)` reduces the rows a query matches to the few numbers a chart needs, in the worker, so a chart of a 100 MB file moves kilobytes between threads.

## Changing data

- [Editing and export](editing-and-export.md): Edits as an overlay with undo and redo, and exports that stream the rows a query matches.

## Guides

- [Without React, and in tests](testing.md): The engine in the calling thread, for tests and Node scripts, and your own source behind the hooks.
