// The docs of the Hooklink packages installed in a project, read from node_modules.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export interface Page {
  package: string;
  version: string;
  /** Path inside the package, such as `docs/hooks/useDebounce.md`. */
  path: string;
  /** The file name without `.md`, such as `useDebounce`. */
  name: string;
  title: string;
  text: string;
  /** The package's exports, from its `docs/spec.json`. Only the first page of each package carries them. */
  exports?: SpecExport[];
  /** The paths it can be imported from, from the same file and on the same page. */
  entries?: string[];
}

export interface SpecExport {
  name: string;
  /** `hook`, `component`, `type` and so on. */
  kind?: string;
  signature?: string;
  /** The path it is imported from. */
  import?: string;
  /** The page about it, such as `docs/charts.md`. */
  docs?: string;
}

// A package without the list, or with a broken one, just has none.
function readSpec(dir: string): { exports: SpecExport[]; entries: string[] } {
  try {
    const { exports, entries } = JSON.parse(readFileSync(join(dir, 'docs', 'spec.json'), 'utf8')) as { exports?: unknown; entries?: unknown };
    return {
      exports: Array.isArray(exports) ? exports.filter((e): e is SpecExport => typeof (e as SpecExport | null)?.name === 'string') : [],
      entries: Array.isArray(entries) ? entries.filter((e): e is string => typeof e === 'string') : [],
    };
  } catch {
    return { exports: [], entries: [] };
  }
}

const PACKAGES = ['react-hooklink', 'react-hooklink-ui', 'react-hooklink-data', 'react-hooklink-ai'];

function markdown(dir: string, prefix: string): string[] {
  if (!existsSync(join(dir, prefix))) return [];
  return readdirSync(join(dir, prefix), { withFileTypes: true }).flatMap((entry) => {
    const path = `${prefix}/${entry.name}`;
    if (entry.isDirectory()) return markdown(dir, path);
    return entry.name.endsWith('.md') ? [path] : [];
  });
}

/** Looks in `root`'s node_modules and then each parent's, as Node does, so a workspace works too. */
export function findPackages(root: string): Map<string, string> {
  const found = new Map<string, string>();
  let dir = root;
  for (;;) {
    for (const name of PACKAGES) {
      const path = join(dir, 'node_modules', '@koiwu', name);
      if (!found.has(name) && existsSync(join(path, 'package.json'))) found.set(name, path);
    }
    if (dirname(dir) === dir) return found;
    dir = dirname(dir);
  }
}

/** The pages of one package, from its folder: its `AGENTS.md` and every Markdown file under `docs/`. */
export function readPackage(dir: string, short: string): Page[] {
  const pages: Page[] = [];
  const { version } = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')) as { version: string };
  const files = [...(existsSync(join(dir, 'AGENTS.md')) ? ['AGENTS.md'] : []), ...markdown(dir, 'docs')];
  for (const path of files) {
    const text = readFileSync(join(dir, path), 'utf8');
    const name = path.slice(path.lastIndexOf('/') + 1, -3);
    pages.push({ package: `@koiwu/${short}`, version, path, name, title: /^# (.+)$/m.exec(text)?.[1] ?? name, text });
  }
  const { exports, entries } = readSpec(dir);
  if (pages[0] && exports.length) Object.assign(pages[0], { exports, entries });
  return pages;
}

export function loadPages(root: string): Page[] {
  return [...findPackages(root)].flatMap(([short, dir]) => readPackage(dir, short));
}
