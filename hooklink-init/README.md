# @koiwu/hooklink-init

One command that sets a project up so coding agents reach for Hooklink. It writes the one change the evals
measured a saving for, the pointer line, into every place an agent reads first, and connects the Hooklink MCP
server.

New in Hooklink 1.6. It is not on npm yet; `hooklink init` in `@koiwu/react-hooklink-ai`'s command line will run
it once 1.5 is merged.

## What it changes

| File | Change |
| --- | --- |
| `package.json` | Installs the Hooklink packages the project doesn't have yet, with its own package manager (npm, pnpm, yarn or bun, from the lockfile) |
| `AGENTS.md`, `CLAUDE.md` | Adds the pointer line between `<!-- hooklink:start -->` and `<!-- hooklink:end -->`, at the end; creates the file if there is none |
| `.cursor/rules/hooklink.mdc` | A Cursor rule that is always on, with the pointer line |
| `.mcp.json` | The `hooklink` MCP server for Claude Code, which VS Code also reads. The hosted server's address names the versions the project has, such as `https://hooklink.org/mcp?core=1.5.0`, so it answers from their docs; run init again after an upgrade |
| `.cursor/mcp.json` | The `hooklink` MCP server for Cursor |
| `.codex/config.toml` | The `hooklink` MCP server for Codex, between `# hooklink:start` and `# hooklink:end`. Only when the project has a `.codex/` folder or you pass `--codex`; Codex reads it once you trust the project. A `hooklink` server the project wrote itself is left alone. |
| `eslint.config.js` (or `.mjs`, `.ts`, `.mts`) | Turns on the Hooklink lint rules with the `recommended` preset: one import and `hooklink.configs.recommended` at the end of the exported list, and `@koiwu/eslint-plugin-hooklink` installed as a dev dependency. Not yet: the plugin isn't on npm, so for now this happens only in a project that already has it, and otherwise init says it left the rules off. |

It shows every change first and asks before it writes. Where no one can answer, as in CI, it changes nothing
unless you pass `--yes`.

What's already in those files stays. In the Markdown files only the marked block is Hooklink's; in the JSON files
only the `hooklink` server entry is, and the file's indentation is kept. A `hooklink.mdc` that Hooklink didn't
write, or a JSON file that can't be read, is left alone and listed as skipped. Running it again replaces only
Hooklink's parts, so a second run on a set-up project changes nothing.

ESLint configs vary, so init only edits the newer flat config, and only where its `export default` is a list
(`[...]`) or a call such as `defineConfig(...)` or `tseslint.config(...)`. Then the rules are on for every agent
that runs ESLint, and a Hooklink mistake is reported while the code is written. An older `.eslintrc` file, a
CommonJS config or one built another way is not edited: init prints the lines to add instead. A project with no
ESLint is told so, and init doesn't install ESLint into it.

The pointer line:

> This app uses Hooklink. Before you use `@koiwu/react-hooklink`, `@koiwu/react-hooklink-ui`,
> `@koiwu/react-hooklink-data` or `@koiwu/react-hooklink-ai`, read the `AGENTS.md` in that package
> (`node_modules/@koiwu/<package>/AGENTS.md`).

## Use

```sh
npx @koiwu/hooklink-init                         # the project in this folder
npx @koiwu/hooklink-init --packages core,ui,data  # which packages to have
npx @koiwu/hooklink-init --dry-run               # show the changes and stop
npx @koiwu/hooklink-init --yes                   # make them without asking
```

| Option | Meaning |
| --- | --- |
| `--packages <list>` | `core`, `ui`, `data`, `ai`, comma-separated. Default: the ones already in `package.json`, or `core`. |
| `--mcp <kind>` | `local` (the server in `@koiwu/react-hooklink-ai`, which reads the docs of the versions installed), `hosted` (`https://hooklink.org/mcp`, the docs of released versions, nothing to install) or `none`. Default: `local` with the AI package, `hosted` without it. |
| `--codex` | Add the server to `.codex/config.toml` for Codex, even where there is no `.codex/` folder yet. |
| `--no-codex` | Leave `.codex/config.toml` as it is. |
| `--no-cursor` | Leave out the two Cursor files. |
| `--no-eslint` | Leave the ESLint config as it is. |
| `--no-install` | Write the files, install nothing. |
| `--dry-run` | Show the changes and stop. |
| `--yes` | Make the changes without asking. |
| `--json` | Print the plan as JSON. |

```text
hooklink init will:

  run      npm install @koiwu/react-hooklink
  ~ update AGENTS.md: the pointer line, between hooklink markers
  + create CLAUDE.md: the pointer line, between hooklink markers
  + create .cursor/rules/hooklink.mdc: a rule that is always on, with the pointer line
  + create .mcp.json: the hosted Hooklink MCP server for Claude Code
  + create .cursor/mcp.json: the hosted Hooklink MCP server for Cursor

6 changes.
```

From code, `plan(root, options)` returns the changes without making them, and `apply(plan)` makes them.

## Tests

```sh
cd hooklink-init && npm test
```
