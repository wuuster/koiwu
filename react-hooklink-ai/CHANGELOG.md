# Changelog

## 0.1.2

- Fixed: `check_snippet` accepted another hook imported from a single-hook path.
- Smaller install: no source maps and no changelog in the package, and `docs/spec.json` has one export per line.
- Cheaper lookups: `find_hook` knows the words people use ("keyboard shortcut"), a search with no full match and `get_page` for `api.md` answer in a few lines, and `get_signature` gives a class's members.
- `find_hook` gives the best match with its parameters, so a second call is often not needed.
- `check_snippet` reports imports that would not compile.
- `hooklink signature <name>`.
- MCP server: a `get_signature` tool, which gives one export with every prop it takes, inherited ones too; `get_page` finds an export that shares a page; a misspelled name gets the closest names; `search_docs` ranks sections instead of asking for every word on one line; the server says when to use it.
- A new `docs/api.md` has every export on a line each, and `AGENTS.md` says to try the docs server, or that file, before reading built files.

## 0.1.1

- `docs/spec.json`, for coding tools: every export with its import path, signature, summary and a complete example that is type-checked and loaded on a server, plus its traps, review notes, server rendering, React Native and sensitive-data marks.
- `hooklink init`, `hooklink check` and `hooklink size` run `@koiwu/hooklink-init` and `@koiwu/hooklink-check`.
- `check_snippet` names the lint rule behind each finding and whether it is required or recommended, and agrees with the lint rules on shared cases: a decimal without a scale only where columns are declared (also `setColumnType` and columns held in a variable), no stylesheet warning for hooks, constants or type imports, sums turned into numbers by `+`, `parseInt`, `Math` or arithmetic (also behind a fallback such as `?? '0'`), and `inspector` under another name. It reads only code, not comments, strings or JSX text, knows which names a function's parameters hide, and follows development checks through `if`/`else`, `&&`, `||`, `?:`, early returns and constants.
- Each MCP tool has a title and is marked read-only, so a client can show its name in words and doesn't need to ask before a call.
- React Native results in the spec come from reading the source, not from a device.

## 0.1.0

First version.

- `useStreamAnnouncer`: speaks streamed text by sentence, or once at the end.
- `ToolCall`: a tool call with its inputs and an approval step.
- `useDataAnswer`, in `./data`: a model writes a query, the data engine computes the figures.
- `useTextStream`, `useStickToBottom`, `StreamingText` and `MessageList` for streamed answers.
- `fromAISDK` and `statusFromAISDK`, for the messages of the AI SDK’s `useChat`. Tested with AI SDK 7.
- `useFormSuggestions`: values a model suggests, written only when accepted. `acceptAll` leaves filled fields alone.
- `hooklink-mcp`: a local MCP server over the docs of the installed Hooklink packages.
- A `hooklink` command with `docs` and `search`, over the same docs as the MCP server.
