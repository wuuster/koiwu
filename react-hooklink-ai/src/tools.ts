// `hooklink init`, `check` and `size` are their own packages, so that this one stays free of dependencies.
// The project's copy runs when it has one; otherwise npx fetches it, after asking.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const TOOLS: Record<string, string> = { init: '@koiwu/hooklink-init', check: '@koiwu/hooklink-check', size: '@koiwu/hooklink-check' };

export interface Run {
  file: string;
  args: string[];
}

export function toolRun(argv: readonly string[], cwd: string, node: string = process.execPath, platform: string = process.platform): Run | undefined {
  const [name = '', ...rest] = argv;
  const pkg = Object.hasOwn(TOOLS, name) ? TOOLS[name]! : undefined;
  if (!pkg) return undefined;
  const bin = `hooklink-${name}`;
  for (let dir = cwd; ; dir = dirname(dir)) {
    const folder = join(dir, 'node_modules', pkg);
    if (existsSync(join(folder, 'package.json'))) {
      const script = (JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8')) as { bin?: Record<string, string> }).bin?.[bin];
      if (script) return { file: node, args: [join(folder, script), ...rest] };
    }
    if (dirname(dir) === dir) break;
  }
  const args = ['-p', pkg, bin, ...rest];
  // On Windows `npx` is a .cmd file, which only a shell can start, so its script is run with Node instead.
  return platform === 'win32'
    ? { file: node, args: [join(dirname(node), 'node_modules', 'npm', 'bin', 'npx-cli.js'), ...args] }
    : { file: 'npx', args };
}
