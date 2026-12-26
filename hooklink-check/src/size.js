// hooklink size: what each Hooklink import costs a project. It bundles every import the project's code makes (or,
// with `all`, every export the installed packages have) the way an app bundler would, with React left out, and
// reports two numbers for each:
//
// - gzipped: with unused code dropped, as Vite, webpack, Rollup and esbuild do;
// - without dropping unused code, as React Native's Metro does. There an import from the package's main entry
//   loads the whole entry, and a path that loads one export (`@koiwu/react-hooklink/useDebounce`) loads only it.
//
// It uses the esbuild and TypeScript the project has installed, like the rest of hooklink check, and reads each
// export's size budget from the installed spec where the spec gives one.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { fromProject, sourceFiles } from './check.js';

const PACKAGES = ['react-hooklink', 'react-hooklink-ui', 'react-hooklink-data', 'react-hooklink-ai'];
const isHooklink = (source) => /^@koiwu\/react-hooklink(?:-[a-z]+)?(?:\/|$)/.test(source);

/** The installed specs, found from the project folder as Node would find the packages. */
export function installedSpecs(root) {
  const specs = [];
  for (const name of PACKAGES) {
    // Looked up by folder, not resolved, so a package linked into node_modules (a workspace) counts too.
    for (let dir = resolve(root); ; dir = dirname(dir)) {
      const file = join(dir, 'node_modules', '@koiwu', name, 'docs', 'spec.json');
      if (existsSync(file)) {
        try {
          specs.push(JSON.parse(readFileSync(file, 'utf8')));
        } catch {
          // A spec that can't be read gives no budgets or single-export paths; the sizes are still measured.
        }
        break;
      }
      if (dirname(dir) === dir) break;
    }
  }
  return specs;
}

/**
 * The Hooklink values a file imports, as { name, source }. Type-only imports are left out, since they add no code.
 * A namespace import (`import * as h`) counts as the whole entry.
 */
export function importsIn(text, ts) {
  const out = [];
  if (ts) {
    const file = ts.createSourceFile('x.tsx', text, ts.ScriptTarget.Latest, false, ts.ScriptKind.TSX);
    for (const node of file.statements) {
      if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) continue;
      const source = node.moduleSpecifier.text;
      const clause = node.importClause;
      if (!isHooklink(source) || !clause || clause.isTypeOnly) continue;
      const bindings = clause.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) out.push({ name: '*', source });
      else if (bindings) for (const el of bindings.elements) if (!el.isTypeOnly) out.push({ name: (el.propertyName ?? el.name).text, source });
    }
    return out;
  }
  // Without TypeScript: a plain reading of `import { a, b as c } from '...'`, enough for ordinary code.
  for (const m of text.matchAll(/import\s+(?!type\s)(?:\*\s+as\s+\w+|\{([^}]*)\})\s*from\s*['"]([^'"]+)['"]/g)) {
    const source = m[2];
    if (!isHooklink(source)) continue;
    if (m[1] === undefined) {
      out.push({ name: '*', source });
      continue;
    }
    for (const part of m[1].split(',')) {
      const name = part.trim();
      if (!name || name.startsWith('type ')) continue;
      out.push({ name: name.split(/\sas\s/)[0].trim(), source });
    }
  }
  return out;
}

/** Bundles `code` the way an app would, React left out, and measures it. */
async function measure(esbuild, root, code) {
  const { outputFiles } = await esbuild.build({
    stdin: { contents: code, resolveDir: resolve(root), loader: 'js' },
    bundle: true,
    minify: true,
    format: 'esm',
    platform: 'browser',
    external: ['react', 'react-dom', 'react/*', 'react-dom/*'],
    loader: { '.css': 'empty' },
    write: false,
    logLevel: 'silent',
  });
  // An app already has React, so only Hooklink's own code counts.
  const text = outputFiles[0].text.replace(/import(\{[^}]*\}from)?"react(?:-dom)?(?:\/[^"]*)?";/g, '').trim();
  return { minified: text.length, gzipped: text ? gzipSync(text).length : 0 };
}

/**
 * Measures the imports. Returns { rows, total, problems }: one row per import, with `gzipped`, `minified`, `metro`
 * (gzipped, nothing dropped), `budget` and `over` where the spec has a budget.
 */
export async function size(root = '.', { dirs = ['src'], all = false, only = [], specs: given } = {}) {
  const problems = [];
  const esbuildPath = fromProject(root, 'esbuild');
  if (!esbuildPath) return { rows: [], problems: ["esbuild isn't installed in this project, so nothing could be measured. Install it with: npm install --save-dev esbuild"] };
  const esbuild = await import(pathToFileURL(esbuildPath).href);
  const tsPath = fromProject(root, 'typescript');
  const ts = tsPath ? (await import(pathToFileURL(tsPath).href)).default : undefined;

  // `specs` replaces the installed ones (tests use this).
  const specs = given ?? installedSpecs(root);
  if (!specs.length) problems.push("No Hooklink package is installed here, so there's nothing to measure.");
  const known = new Map();
  for (const spec of specs) for (const e of spec.exports ?? []) if (e.kind !== 'type') known.set(`${e.import} ${e.name}`, e);
  const byEntry = new Map();
  for (const e of known.values()) if (e.entry) byEntry.set(`${e.entry} ${e.name}`, e);

  // What to measure: { name, source, files } for each import.
  const wanted = new Map();
  const add = (name, source, file) => {
    const key = `${source} ${name}`;
    const row = wanted.get(key) ?? { name, source, files: new Set() };
    if (file) row.files.add(file);
    wanted.set(key, row);
  };
  if (all) for (const e of known.values()) add(e.name, e.import);
  else {
    for (const file of sourceFiles(root, dirs)) {
      for (const { name, source } of importsIn(readFileSync(file, 'utf8'), ts)) add(name, source, relative(resolve(root), file).split(sep).join('/'));
    }
  }
  let list = [...wanted.values()];
  if (only.length) {
    list = list.filter((row) => only.includes(row.name));
    const absent = only.filter((name) => !list.some((row) => row.name === name));
    if (absent.length) problems.push(`Not found among the imports, so not measured: ${absent.join(', ')}.`);
  }

  const loaded = new Map();
  const whole = async (path) => {
    if (!loaded.has(path)) loaded.set(path, (await measure(esbuild, root, `import * as all from '${path}'; globalThis.__hooklink = all;`)).gzipped);
    return loaded.get(path);
  };
  const rows = [];
  for (const row of list) {
    const spec = known.get(`${row.source} ${row.name}`) ?? byEntry.get(`${row.source} ${row.name}`);
    const out = { name: row.name, source: row.source, files: [...row.files].sort() };
    try {
      const shaken = await measure(esbuild, root, row.name === '*' ? `export * from '${row.source}';` : `export { ${row.name} } from '${row.source}';`);
      out.gzipped = shaken.gzipped;
      out.minified = shaken.minified;
      // Without dropping unused code, the whole module the import names is loaded: from the main entry, all of it.
      out.metro = await whole(row.source);
      if (spec?.entry && spec.entry !== row.source) {
        out.alone = spec.entry;
        out.metroAlone = await whole(spec.entry);
      }
    } catch (error) {
      problems.push(`${row.name} from ${row.source} could not be bundled: ${String(error.message ?? error).trim().split('\n')[0]}`);
      continue;
    }
    const budget = spec?.size?.budget;
    if (typeof budget === 'number') {
      out.budget = budget;
      out.over = out.gzipped > budget;
    }
    rows.push(out);
  }
  rows.sort((a, b) => b.gzipped - a.gzipped || a.name.localeCompare(b.name));

  let total;
  const values = rows.filter((r) => r.name !== '*');
  if (rows.length > 1) {
    const bySource = new Map();
    for (const r of rows) bySource.set(r.source, [...(bySource.get(r.source) ?? []), r.name]);
    const code = [...bySource].map(([source, names], i) => (names.includes('*') ? `export * as all${i} from '${source}';` : `export { ${names.join(', ')} } from '${source}';`)).join('\n');
    try {
      total = await measure(esbuild, root, code);
    } catch {
      total = undefined;
    }
  }
  return { rows, total, problems, measured: values.length };
}

const n = (bytes) => bytes.toLocaleString('en-US');

/** The report as plain text for a terminal. */
export function formatSize(result) {
  const lines = [];
  if (result.rows.length) {
    const hasBudget = result.rows.some((r) => r.budget !== undefined);
    const hasAlone = result.rows.some((r) => r.alone);
    const header = ['Import', 'From', 'Gzipped', 'Metro', ...(hasAlone ? ['Metro alone'] : []), ...(hasBudget ? ['Budget'] : [])];
    const body = result.rows.map((r) => [
      r.name === '*' ? 'everything (import *)' : r.name,
      r.source,
      n(r.gzipped),
      n(r.metro),
      ...(hasAlone ? [r.alone ? n(r.metroAlone) : ''] : []),
      ...(hasBudget ? [r.budget === undefined ? '' : `${n(r.budget)}${r.over ? ' over' : ''}`] : []),
    ]);
    const widths = header.map((h, i) => Math.max(h.length, ...body.map((row) => row[i].length)));
    const line = (cells) => cells.map((c, i) => (i >= 2 ? c.padStart(widths[i]) : c.padEnd(widths[i]))).join('  ').trimEnd();
    lines.push(line(header), ...body.map(line));
    if (result.total) lines.push('', `All of them together: ${n(result.total.gzipped)} bytes gzipped.`);
    lines.push('', 'Gzipped is what a bundler that drops unused code adds (Vite, webpack, Next.js). Metro is what React Native adds, since it keeps the whole module an import names.');
    if (hasAlone) lines.push(`Metro alone is the same import from its own path, such as ${result.rows.find((r) => r.alone).alone}, which React Native apps can use to load less.`);
    const over = result.rows.filter((r) => r.over);
    if (over.length) lines.push('', `Over budget: ${over.map((r) => `${r.name} (${n(r.gzipped)} of ${n(r.budget)})`).join(', ')}.`);
  } else if (!result.problems.length) {
    lines.push('No Hooklink imports found.');
  }
  if (result.problems.length) lines.push('', ...result.problems);
  return lines.join('\n').trim();
}

/** The report as Markdown, for a CI summary. */
export function formatSizeMarkdown(result) {
  const hasBudget = result.rows.some((r) => r.budget !== undefined);
  const out = ['### Hooklink size', ''];
  if (result.rows.length) {
    const hasAlone = result.rows.some((r) => r.alone);
    out.push(
      `| Import | From | Gzipped (bytes) | Metro (bytes) |${hasAlone ? ' Metro alone (bytes) |' : ''}${hasBudget ? ' Budget |' : ''}`,
      `|---|---|---:|---:|${hasAlone ? '---:|' : ''}${hasBudget ? '---:|' : ''}`,
    );
    for (const r of result.rows) {
      const alone = hasAlone ? ` ${r.alone ? n(r.metroAlone) : ''} |` : '';
      const budget = hasBudget ? ` ${r.budget === undefined ? '' : `${n(r.budget)}${r.over ? ' **over**' : ''}`} |` : '';
      out.push(`| ${r.name === '*' ? 'everything' : `\`${r.name}\``} | \`${r.source}\` | ${n(r.gzipped)} | ${n(r.metro)} |${alone}${budget}`);
    }
    out.push('', 'Gzipped: with unused code dropped (Vite, webpack, Next.js). Metro: React Native, which keeps the whole module an import names. Metro alone: the same import from its own path.');
    if (result.total) out.push('', `All of them together: ${n(result.total.gzipped)} bytes gzipped.`);
  } else if (!result.problems.length) out.push('No Hooklink imports found.');
  if (result.problems.length) out.push('', ...result.problems.map((p) => `- ${p}`));
  return out.join('\n');
}
