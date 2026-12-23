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
| `get_page` | One docs page |
| `search_docs` | Lines of the docs holding every word of a query |
| `check_snippet` | Known traps in a piece of code: a decimal column with no scale, a missing stylesheet, the inspector outside development, a total turned into a number |
