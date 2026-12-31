# Worker setup

The engine runs in a Web Worker, which `createDataSource` and `useDataSource` start with `new Worker(new URL('./worker.js', import.meta.url), { type: 'module' })`. A bundler that understands that form finds and emits the worker for you.

## Vite

Nothing to configure. With Vite 8 the dev server serves the worker from the package, and `vite build` emits it as its own file (`dist/assets/worker-<hash>.js`, about 70 KB). Do not add the package to `optimizeDeps.exclude` or write a worker of your own. The engine is tested with Vite, built and previewed, in Chromium, Firefox and WebKit.

A Content-Security-Policy needs `worker-src 'self'` (or `script-src 'self'` where `worker-src` is not set).

## Next.js

Nothing to configure. Put `'use client'` at the top of a file that calls `useDataSource`. A production build of Next.js 16.5.3 finds the worker with Turbopack and with webpack; a small app with the data table and an exact sum was tried by hand in Chromium. It isn't part of the automated tests.

## Other bundlers

webpack 5 on its own understands the same `new URL(..., import.meta.url)` form but has not been tried here. If the worker fails to load, `snapshot.status` becomes `error`, with a `DataError` whose code is `worker-error` or `worker-terminated`.

## Server rendering

`useDataSource` starts sources in effects, never while rendering, so a component that uses it renders on the server: the snapshot is empty and `status` is `opening` until the browser takes over. Do not call `createDataSource` during render. On a server or in Node, where there is no `Worker`, it throws a `DataError` with code `unsupported`.

## Tests

jsdom and Node have no Web Worker. Run the engine in the test's own thread by passing `create` to `useDataSource`:

```tsx
import { createInlineSource } from '@koiwu/react-hooklink-data/engine';
import { useDataSource, useDataSummary } from '@koiwu/react-hooklink-data/react';

export function TestableTotal({ files }: { files: File[] }) {
  const data = useDataSource(files, { create: createInlineSource, columns: { amount: { type: 'decimal', scale: 2 } } });
  const { stats } = useDataSummary(data, 'amount');
  return <p>{stats?.sum}</p>;
}
```

In an app, leave `create` out, or pass it through a prop only tests set. Use the browser's File in apps. In tests, use a global File with `stream()` and `arrayBuffer()` if available. If jsdom lacks these, use `File` from `node:buffer` in a Node test project with Node type declarations enabled. Browser code needs no Node import. Without React, `createInlineSource(files)` gives a source to call directly; see [Without React, and in tests](testing.md).
