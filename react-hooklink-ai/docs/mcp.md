<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# MCP server

## MCP server

A local [Model Context Protocol](https://modelcontextprotocol.io) server that answers a coding agent from the docs of the Hooklink versions installed in your project. It runs on your machine, reads `node_modules`, and makes no network request.

```bash
claude mcp add hooklink -- npx -p @koiwu/react-hooklink-ai hooklink-mcp
```

For another client, run `npx -p @koiwu/react-hooklink-ai hooklink-mcp` over stdio in the project folder, or pass `--root <folder>`.

| Tool | What it does |
|---|---|
| `find_hook` | The hooks and components that fit a job, with an example |
| `get_page` | One docs page, by page or export name |
| `get_signature` | The exact props, options and return type of one export |
| `search_docs` | The sections of the docs that best match a query |
| `check_snippet` | Known traps in a piece of code, leaving comments and strings aside: a decimal column with no scale, a missing stylesheet, the inspector outside development, a total turned into a number |

### Hosted

`https://hooklink.org/mcp` is the same server over HTTP, for when nothing is installed yet. It needs no key and answers from the docs of released packages. To have it answer from the versions your project has, name them in the address, such as `https://hooklink.org/mcp?core=1.5.0&ui=0.3.0` (`core`, `ui`, `data`, `ai`). A package it has no docs for at that version is answered from the closest version it has, and the answer says so.

```bash
claude mcp add --transport http hooklink https://hooklink.org/mcp
```

`check_snippet` sends your code to that server. Use the local one if it must not leave your machine.

### Other clients

Each of these adds the hosted server; the second line, where there is one, adds the local one instead.

- **Cursor:** [add to Cursor](https://cursor.com/en/install-mcp?name=hooklink&config=eyJ1cmwiOiJodHRwczovL2hvb2tsaW5rLm9yZy9tY3AifQ%3D%3D), or put `"hooklink": { "command": "npx", "args": ["-p", "@koiwu/react-hooklink-ai", "hooklink-mcp"] }` under `mcpServers` in `.cursor/mcp.json`.
- **VS Code:** [add to VS Code](https://insiders.vscode.dev/redirect?url=vscode%3Amcp%2Finstall%3F%257B%2522name%2522%253A%2522hooklink%2522%252C%2522type%2522%253A%2522http%2522%252C%2522url%2522%253A%2522https%253A%252F%252Fhooklink.org%252Fmcp%2522%257D). VS Code also reads a `.mcp.json` at the project's root, the file `claude mcp add --scope project` writes, so one file can serve both.
- **Codex:** `codex mcp add hooklink --url https://hooklink.org/mcp`, or `codex mcp add hooklink -- npx -p @koiwu/react-hooklink-ai hooklink-mcp`. Both write `~/.codex/config.toml`. For one project, put the server under `[mcp_servers.hooklink]` in the project's `.codex/config.toml`, which Codex reads once you trust the project.
- **Claude Code plugin:** the [`hooklink-claude-plugin`](https://github.com/wuuster/koiwu/tree/master/hooklink-claude-plugin) folder in Hooklink's repository adds the hosted server and two skills, one that reads these notes before a Hooklink import and one that checks the code. To install it, run `claude plugin marketplace add wuuster/koiwu`, then `claude plugin install react-hooklink@hooklink`.
- **ChatGPT:** on the web, open Plugins, press +, choose **Add custom MCP server**, name it Hooklink, and give `https://hooklink.org/mcp` as its URL. The server needs no key, so it needs no authentication. ChatGPT can't reach a server on your machine, so only the hosted one works there. Which plans can add a server, and who in a workspace may, is set by OpenAI; Hooklink's tools only read, so a plan limited to reading is enough. Every snippet you ask it to check goes to hooklink.org.
