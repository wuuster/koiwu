# Hooklink plugin for Claude Code

A Claude Code plugin, `react-hooklink`, for projects that use Hooklink, the React library from `@koiwu/react-hooklink`. It isn't connected to other products called Hooklink. It adds:

- the hosted Hooklink MCP server, `https://hooklink.org/mcp` (`find_hook`, `get_page`, `search_docs`, `check_snippet`);
- the skill `/react-hooklink:use-hooklink`, which has Claude read the installed packages' `AGENTS.md` and `docs/spec.json` before it uses an export. Its first paragraph is the pointer line that `hooklink init` writes, the one change with a measured saving in Hooklink's evals;
- the skill `/react-hooklink:check-hooklink`, which runs the Hooklink lint rules and the type check and reviews a diff against the spec's traps and review notes.

Claude runs both skills on its own when they fit; you can also call them by name.

New in Hooklink 1.6. The repository is its own plugin marketplace, so one command installs it:

```sh
claude plugin marketplace add wuuster/koiwu && claude plugin install react-hooklink@hooklink
```

To try it from a clone of the repository:

```sh
claude plugin validate ./hooklink-claude-plugin
claude --plugin-dir ./hooklink-claude-plugin
```

In a project that already has `@koiwu/react-hooklink-ai`, the local MCP server answers from the versions you have installed and sends nothing off your machine; `hooklink init` sets that up instead of the hosted one. `check_snippet` on the hosted server sends the code you pass it to hooklink.org, so the plugin has Claude ask you first, each time.

## Privacy

The plugin contains no program or server of its own and collects nothing itself. Its `check-hooklink` skill asks Claude to run your project's own ESLint and type checker, on your machine and with the permissions you give it. When Claude uses the MCP server, the search words and page names it looks up go to hooklink.org, Hooklink's own server, which answers and doesn't save them. Your code goes there only through `check_snippet`, and the plugin's skill has Claude show you the code and wait for your yes before each call. The [privacy policy](https://hooklink.github.io/privacy/) has the details.

## Tests

```sh
node --test scripts/claude-plugin.test.mjs
```

Run them from a clone of the repository. They check the manifest, the MCP config and each skill's frontmatter, and that the first skill still carries the pointer line `hooklink init` writes.
