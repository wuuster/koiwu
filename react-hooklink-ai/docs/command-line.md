<!-- Generated from README.md by scripts/agent-docs.mjs. Edit the README, then run `npm run docs`. -->

# Command line

## Command line

The same lookups for agents and CI jobs that can run a command but not an MCP server. It reads the docs of the Hooklink packages installed in the project, and needs no network once installed.

```bash
npx -p @koiwu/react-hooklink-ai hooklink docs
```

```bash
npx -p @koiwu/react-hooklink-ai hooklink docs useDebounce
```

```bash
npx -p @koiwu/react-hooklink-ai hooklink signature BarChart
```

```bash
npx -p @koiwu/react-hooklink-ai hooklink search scroll lock
```

The same command also starts Hooklink's project tools, which are separate packages:

```bash
npx -p @koiwu/react-hooklink-ai hooklink init
```

```bash
npx -p @koiwu/react-hooklink-ai hooklink check
```

```bash
npx -p @koiwu/react-hooklink-ai hooklink size
```

- `init` runs the project's copy of `@koiwu/hooklink-init`, and `check` and `size` that of `@koiwu/hooklink-check`, or fetch it with `npx`, which asks first. Their options pass through, such as `hooklink init --dry-run`.
- `docs` lists the pages; `docs <name>` prints one; `signature <name>` prints one export's props; `search <words>` prints the best matching lines.
- `--root <folder>` reads another project.
- Exit code 0 means found, 1 nothing found, 2 wrong usage.
- Keep the `-p @koiwu/react-hooklink-ai`: `npx hooklink` alone could fetch an unrelated package where this one is not installed.
