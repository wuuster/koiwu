---
name: verify
description: Run the Hooklink packages the way an app and a coding agent meet them, to check a change at runtime.
---

# Verifying Hooklink changes

Work in a temporary folder, not in the repo. Use the packed packages, never `src/`.

1. Build, then in each package: `npm pack --ignore-scripts --pack-destination <tmp>/packs`.
2. Copy any Vite + React app to `<tmp>/app`, and unpack each tarball into `app/node_modules/@koiwu/<name>/`
   (`tar -xzf <pack> -C <folder> --strip-components=1`).
3. Write `src/App.tsx` from the packages' `AGENTS.md` and `docs/api.md` only, then `vite build` and
   `vite preview --port 5233`. The browser pane needs a temporary entry in `.claude/launch.json`; remove it after.

Surfaces worth driving:

- **UI:** form save and errors, uploading bad files (ragged, binary, empty, too big), 100,000 rows, dark theme, 375 px.
- **Docs server:** newline-delimited JSON-RPC on stdin of `app/node_modules/@koiwu/react-hooklink-ai/dist/mcp.js`
  (`initialize`, `notifications/initialized`, `tools/call`). Also `node_modules/.bin/hooklink`.
- **Data engine:** a `.mjs` in the app importing `createInlineSource` from `@koiwu/react-hooklink-data/engine`.

Gotchas:

- To compile a sample `.tsx` next to a `tsconfig.json`, pass `--ignoreConfig` to `tsc`, or nothing is checked.
- The browser tool's `type` action inserts the whole string at once, like a paste.
