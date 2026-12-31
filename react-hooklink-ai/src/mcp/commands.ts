// The `hooklink` command: the MCP server's lookups for agents and CI jobs that can run a command.
import { loadPages } from './docs';
import { callTool, CLI } from './tools';

export const USAGE = `Usage: hooklink <command> [--root <project folder>]

  docs              List the docs pages of the installed Hooklink packages
  docs <name>       Print one page, such as useDebounce or recipes
  signature <name>  Print one export's props and return type, such as BarChart
  search <words>    Print the lines that hold every word
  init [options]    Set the project up for coding agents (runs @koiwu/hooklink-init; init --help)
  check [options]   Run the lint rules, type check and accessibility test (runs @koiwu/hooklink-check)
  size [options]    Show what each Hooklink import adds to the app (runs @koiwu/hooklink-check)

Exit code: 0 found, 1 nothing found, 2 wrong usage.`;

export interface Result {
  out: string;
  code: 0 | 1 | 2;
}

export function command(argv: readonly string[], cwd: string): Result {
  const args = [...argv];
  let root = cwd;
  const at = args.indexOf('--root');
  if (at >= 0) {
    const [, folder] = args.splice(at, 2);
    if (!folder) return { out: USAGE, code: 2 };
    root = folder;
  }
  const [name, ...rest] = args;
  if (name === '--help' || name === '-h' || name === 'help') return { out: USAGE, code: 0 };

  if (name === 'docs' && rest.length === 0) {
    const pages = loadPages(root);
    if (!pages.length) return { out: `No Hooklink package is installed under ${root}.`, code: 1 };
    return { out: pages.map((p) => `${p.name}\t${p.package}@${p.version}\t${p.title}`).join('\n'), code: 0 };
  }
  if (name === 'docs' && rest.length === 1) {
    const { text, isError } = callTool(root, 'get_page', { name: rest[0] }, loadPages, CLI);
    return { out: text, code: isError ? 1 : 0 };
  }
  if (name === 'signature' && rest.length === 1) {
    const { text, isError } = callTool(root, 'get_signature', { name: rest[0] }, loadPages, CLI);
    return { out: text, code: isError ? 1 : 0 };
  }
  if (name === 'search' && rest.length) {
    const { text, isError } = callTool(root, 'search_docs', { query: rest.join(' ') });
    return { out: text, code: isError || text.startsWith('Nothing holds') ? 1 : 0 };
  }
  return { out: USAGE, code: 2 };
}
