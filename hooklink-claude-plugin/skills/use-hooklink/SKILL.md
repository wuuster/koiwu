---
name: use-hooklink
description: Use when writing or changing React code in a project that has @koiwu/react-hooklink, @koiwu/react-hooklink-ui, @koiwu/react-hooklink-data or @koiwu/react-hooklink-ai in its package.json, or when the user asks for Hooklink. Reads the installed packages' notes for agents before any Hooklink import.
---

This app uses Hooklink. Before you use `@koiwu/react-hooklink`, `@koiwu/react-hooklink-ui`, `@koiwu/react-hooklink-data` or `@koiwu/react-hooklink-ai`, read the `AGENTS.md` in that package (`node_modules/@koiwu/<package>/AGENTS.md`).

Those notes ship with the installed version, so they win over anything you remember about Hooklink. Each package also has `docs/spec.json`: every export with its import path, signature, example and, where there are any, its traps (mistakes that compile and look right) and review notes. Look up an export there before you use it in a way its page doesn't show.

The `hooklink` MCP server answers from the docs of released versions: `find_hook` for the hook or component that fits a job, `get_page` for one page, `search_docs`, and `check_snippet` for known traps in a piece of code. `check_snippet` sends the code to hooklink.org, so don't call it on code the user hasn't said may leave their machine. When the installed version differs from the released one, the files in `node_modules` are right.
