---
name: use-hooklink
description: Use when writing or changing React code in a project that depends on @koiwu/react-hooklink, @koiwu/react-hooklink-ui, @koiwu/react-hooklink-data or @koiwu/react-hooklink-ai, or when the user asks for Hooklink. Reads the docs inside the project's own copy of each package before any Hooklink import.
---

This app uses Hooklink. Before you use `@koiwu/react-hooklink`, `@koiwu/react-hooklink-ui`, `@koiwu/react-hooklink-data` or `@koiwu/react-hooklink-ai`, open `docs/index.md` in the project's own copy of that package. Read the page it says to read first, then the page for each export you use.

Those docs match the version the project has, so they win over anything you remember about Hooklink. Each package also has `docs/spec.json`: every export with its import path, signature, example and, where there are any, its traps (mistakes that compile and look right) and review notes. Look up an export there before you use it in a way its page doesn't show.

The `hooklink` MCP server, at hooklink.org, answers from the docs of released versions: `find_hook` for the React hook or component that fits a job, `get_page` for one page and `search_docs`. Whatever you pass goes to hooklink.org, so pass general words, such as "debounced search box", and Hooklink's own page and export names, never the user's code, file contents, data or project names. When the project's version differs from the released one, the docs in the project are right.

`check_snippet`, on the same server, looks for known traps in a piece of code, and sends that code to hooklink.org. The `check-hooklink` skill checks code on the user's machine, so use that instead. Call `check_snippet` only when the user asks for it or agrees to it: show the code you would send, ask "May I send this code to hooklink.org to check it?", and wait for a yes. A yes covers that code only. Take out anything private first, and send only the lines that use Hooklink.
