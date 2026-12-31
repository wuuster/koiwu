# React Hooklink

Helps Claude build React apps with Hooklink, the React library from `@koiwu/react-hooklink`. It isn't connected to other products called Hooklink. It adds:

- a skill, `use-hooklink`, that has Claude read the docs inside your project's own copy of each Hooklink package before it uses an export, so the code matches the version you have;
- a skill, `check-hooklink`, that lints and type checks the change with your project's own tools, then reviews it against each export's known mistakes;
- Hooklink's docs lookup, an MCP server at `https://hooklink.org/mcp`, with five tools: `find_hook`, `get_page`, `get_signature`, `search_docs` and `check_snippet`.

Claude uses both skills on its own when they fit. You can also call them by name.

## Try it

- "Which Hooklink hook should I use for a debounced search box?"
- "Build a sign-up form with Hooklink."
- "Check the Hooklink code I just changed."

## Privacy

The plugin contains no program or server of its own and collects nothing itself. Its `check-hooklink` skill asks Claude to use your project's own ESLint and type checker, on your machine and only as you allow.

When Claude uses the docs lookup, the search words and page names it looks up go to hooklink.org, Hooklink's own server, which answers and doesn't save them. Your code goes there only through `check_snippet`, and the plugin's skill has Claude show you the code and wait for your yes before each call. The [privacy policy](https://hooklink.github.io/privacy/) has the details.

## More

The [Hooklink docs](https://hooklink.github.io/) cover setup, every hook and component, and a docs lookup that stays on your machine.
