// The Hooklink specs a project has installed: each package's docs/spec.json, found in node_modules from the
// folder ESLint runs in, as Node would find the package. settings.hooklink.specs replaces them (tests use this).
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const PACKAGES = ['react-hooklink', 'react-hooklink-ui', 'react-hooklink-data', 'react-hooklink-ai'];
const cache = new Map();

function fromDisk(cwd) {
  const specs = [];
  for (const name of PACKAGES) {
    for (let dir = resolve(cwd); ; dir = dirname(dir)) {
      const file = join(dir, 'node_modules', '@koiwu', name, 'docs', 'spec.json');
      if (existsSync(file)) {
        try {
          specs.push(JSON.parse(readFileSync(file, 'utf8')));
        } catch {
          // A spec that can't be read counts as no spec: the rules that need it stay quiet.
        }
        break;
      }
      if (dirname(dir) === dir) break;
    }
  }
  return specs;
}

/** An index of the installed specs: exports by import path and name, entries and patterns. */
export function specsFor(context) {
  const given = context.settings?.hooklink?.specs;
  const cwd = context.cwd ?? process.cwd();
  if (!given && cache.has(cwd)) return cache.get(cwd);
  const specs = given ?? fromDisk(cwd);
  const exports = new Map();
  const entries = new Map();
  const replaces = new Map();
  for (const spec of specs) {
    entries.set(spec.package, new Set(spec.entries ?? []));
    for (const e of spec.exports ?? []) {
      exports.set(`${e.import} ${e.name}`, e);
      // The same export, loaded alone from its own path (`@koiwu/react-hooklink/useDebounce`).
      if (e.entry) exports.set(`${e.entry} ${e.name}`, e);
      for (const id of e.replaces ?? []) replaces.set(id, e);
    }
  }
  const index = {
    specs,
    /** The spec entry for `name` imported from `source`, if the installed spec has it. */
    find: (source, name) => exports.get(`${source} ${name}`),
    /** The public import paths of the package `source` belongs to, or undefined without a spec for it. */
    entriesOf: (source) => {
      const pkg = PACKAGES.map((p) => `@koiwu/${p}`).filter((p) => source === p || source.startsWith(`${p}/`)).sort((a, b) => b.length - a.length)[0];
      return pkg ? { pkg, entries: entries.get(pkg) } : undefined;
    },
    /** The Hooklink export that replaces a hand-written pattern, if the installed spec has one. */
    replacing: (id) => replaces.get(id),
  };
  if (!given) cache.set(cwd, index);
  return index;
}

export const isHooklink = (source) => typeof source === 'string' && /^@koiwu\/react-hooklink(?:-[a-z]+)?(?:\/|$)/.test(source);
