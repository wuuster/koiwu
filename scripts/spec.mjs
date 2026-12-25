// Builds each package's docs/spec.json: every export with its kind, import path, signature, summary, example,
// docs page, and the traps and review notes written by hand in spec/notes/<package>.json. See spec/README.md.
//
//   node scripts/spec.mjs            write docs/spec.json in every package
//   node scripts/spec.mjs --check    fail if a spec is out of date, invalid, or a note names an export that isn't there
//   node scripts/spec.mjs --only react-hooklink,react-hooklink-ui    the same, for some packages (the pre-commit hook uses this)
//
// It reads the type declarations in each package's dist/, which is what an app gets from npm, so build the
// packages first (core and data before ui and ai, as CI does).
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const SPEC_VERSION = 1;
export const PACKAGES = ['react-hooklink', 'react-hooklink-ui', 'react-hooklink-data', 'react-hooklink-ai'];

/**
 * The import paths of a package that hold code, with the declaration file each one points to. A pattern such as
 * `"./*": { "types": "./dist/each/*.d.ts" }` gives one path per built file, so it needs the package's folder (`dir`,
 * relative to the repository) to list them; those paths are marked `each`, as they repeat exports of the main entry.
 */
export function entries(pkg, dir) {
  const out = [];
  for (const [sub, target] of Object.entries(pkg.exports ?? {})) {
    if (typeof target !== 'object' || !target.import || !target.types) continue;
    if (!sub.includes('*')) {
      out.push({ import: sub === '.' ? pkg.name : `${pkg.name}/${sub.slice(2)}`, sub, types: target.types });
      continue;
    }
    const [before, after] = target.types.split('*');
    const folder = join(ROOT, dir ?? '', before);
    if (!dir || !existsSync(folder)) {
      out.push({ import: `${pkg.name}/${sub.slice(2)}`, sub, types: target.types, missing: true });
      continue;
    }
    for (const file of readdirSync(folder).filter((f) => f.endsWith(after)).sort()) {
      const name = file.slice(0, -after.length);
      const path = sub.split('*').join(name);
      out.push({ import: `${pkg.name}/${path.slice(2)}`, sub: path, types: before + file, each: true });
    }
  }
  return out;
}

/** The stylesheet that sits beside an entry, such as `forms.css` beside `./forms`, if the package exports one. */
export function stylesheetFor(pkg, sub) {
  const sheet = sub === '.' ? './styles.css' : `${sub}.css`;
  return pkg.exports?.[sheet] ? `${pkg.name}/${sheet.slice(2)}` : undefined;
}

/** The first paragraph of a doc comment, on one line. */
export function firstParagraph(text) {
  const para = text.trim().split(/\n\s*\n/)[0] ?? '';
  return para.replace(/\s*\n\s*/g, ' ').trim();
}

/** `@example` text without its code fence. */
export function exampleCode(text) {
  const m = /```[a-z]*\n([\s\S]*?)\n?```/.exec(text);
  return (m ? m[1] : text).replace(/\s+$/, '');
}

/** `@see node_modules/@koiwu/<pkg>/docs/x.md` as a path inside the package: `docs/x.md`. */
export function docsPath(see, name) {
  // TypeScript splits a @see tag at a name it can look up, so `node_modules /@koiwu/...` comes back with a space.
  see = see.replace(/\s+/g, '');
  const m = new RegExp(`node_modules/${name.replace('/', '\\/')}/((?:docs/[^\\s#]+|AGENTS|README)\\.md)`).exec(see);
  return m?.[1];
}

export function kindOf(name, flags, callable) {
  if (flags.class) return 'class';
  if (flags.typeOnly) return 'type';
  if (/^use[A-Z0-9]/.test(name)) return 'hook';
  if (/^[A-Z]/.test(name) && callable) return 'component';
  return flags.function ? 'function' : 'constant';
}

// The parts of JSON Schema that spec/schema.json uses: enough to check a spec without a dependency.
export function validate(schema, value, path = '', root = schema) {
  if (schema.$ref) return validate(root.$defs[schema.$ref.replace('#/$defs/', '')], value, path, root);
  const errors = [];
  const at = path || 'spec';
  if ('const' in schema && value !== schema.const) errors.push(`${at} must be ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${at} must be one of ${schema.enum.join(', ')}`);
  if (schema.type === 'string') {
    if (typeof value !== 'string') return [...errors, `${at} must be text`];
    if (schema.minLength && value.length < schema.minLength) errors.push(`${at} is empty`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${at} does not match ${schema.pattern}`);
  }
  if (schema.type === 'array') {
    if (!Array.isArray(value)) return [...errors, `${at} must be a list`];
    value.forEach((item, i) => errors.push(...validate(schema.items, item, `${at}[${i}]`, root)));
  }
  if (schema.type === 'object') {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return [...errors, `${at} must be an object`];
    for (const key of schema.required ?? []) if (!(key in value)) errors.push(`${at}.${key} is missing`);
    for (const [key, v] of Object.entries(value)) {
      const sub = schema.properties?.[key];
      if (sub) errors.push(...validate(sub, v, `${at}.${key}`, root));
      else if (schema.additionalProperties === false) errors.push(`${at}.${key} is not a spec field`);
    }
  }
  return errors;
}

async function buildSpec(dir, ts) {
  const pkg = JSON.parse(readFileSync(join(ROOT, dir, 'package.json'), 'utf8'));
  const notesFile = join(ROOT, 'spec', 'notes', `${dir}.json`);
  const notes = existsSync(notesFile) ? JSON.parse(readFileSync(notesFile, 'utf8')) : {};
  const native = JSON.parse(readFileSync(join(ROOT, 'spec', 'notes', 'react-native.json'), 'utf8'));
  const problems = [];
  const list = entries(pkg, dir);
  for (const e of list) if (e.missing) problems.push(`${dir}: ${join(dir, e.types)} matches no file; build the package first`);
  const files = list.filter((e) => !e.missing).map((e) => join(ROOT, dir, e.types));
  for (const f of files) if (!existsSync(f)) problems.push(`${dir}: ${f.slice(ROOT.length + 1)} is missing; build the package first`);
  if (problems.length) return { problems };

  const program = ts.createProgram(files, { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, strict: true, skipLibCheck: true, noEmit: true });
  const checker = program.getTypeChecker();
  const exportsOut = [];
  const seen = new Set();

  for (const entry of list) {
    const source = program.getSourceFile(join(ROOT, dir, entry.types));
    const moduleSymbol = source && checker.getSymbolAtLocation(source);
    if (!moduleSymbol) {
      problems.push(`${dir}: ${entry.types} has no exports`);
      continue;
    }
    for (const exported of checker.getExportsOfModule(moduleSymbol)) {
      const name = exported.getName();
      // A path of its own for one export: note it on the export the main entry already listed.
      const main = entry.each && exportsOut.find((e) => e.name === name && e.import === pkg.name);
      if (main) {
        main.entry ??= entry.import;
        continue;
      }
      const symbol = exported.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(exported) : exported;
      const decls = symbol.getDeclarations() ?? [];
      if (!decls.length) continue;
      const f = symbol.flags;
      const flags = {
        class: Boolean(f & ts.SymbolFlags.Class),
        function: Boolean(f & ts.SymbolFlags.Function),
        typeOnly: !(f & ts.SymbolFlags.Value),
      };
      const valueType = flags.typeOnly ? undefined : checker.getTypeOfSymbolAtLocation(symbol, decls[0]);
      const callable = Boolean(valueType && valueType.getCallSignatures().length);
      const kind = kindOf(name, flags, callable);

      const signature = decls
        .map((d) => {
          const node = ts.isVariableDeclaration(d) ? d.parent.parent : d;
          let text = node.getText().replace(/^declare\s+/, '');
          if (ts.isVariableDeclaration(d)) text = text.replace(/;$/, '');
          return text.replace(/;$/, '');
        })
        .join('\n');

      const doc = ts.displayPartsToString(symbol.getDocumentationComment(checker));
      const tags = symbol.getJsDocTags(checker);
      const tag = (t) => tags.find((x) => x.name === t);
      const tagText = (t) => ts.displayPartsToString(tag(t)?.text ?? []);
      const item = { name, kind, import: entry.import, status: tag('deprecated') ? 'deprecated' : tag('experimental') ? 'experimental' : 'stable', signature };
      const summary = firstParagraph(doc);
      if (summary) item.summary = summary;
      if (tag('example')) item.example = exampleCode(tagText('example'));
      const docs = tags.filter((x) => x.name === 'see').map((x) => docsPath(ts.displayPartsToString(x.text ?? []), pkg.name)).find(Boolean);
      if (docs) item.docs = docs;
      // A hook can only be called in a client component: never in a React Server Component.
      if (kind === 'hook') item.client = true;
      const rn = native[entry.import]?.[name];
      if (rn) item.platforms = { reactNative: rn };
      if (kind === 'component') {
        const sheet = stylesheetFor(pkg, entry.sub);
        if (sheet) item.stylesheet = sheet;
      }

      // A package's usual size budget applies to each of its exports that has code.
      if (notes.$size && kind !== 'type') item.size = { budget: notes.$size.budget };
      const note = notes[name];
      if (note) {
        if (note.summary && !item.summary) item.summary = note.summary;
        for (const key of ['status', 'client', 'role', 'keyboard', 'example', 'serverRendering', 'sensitive', 'traps', 'review', 'replaces', 'deprecated', 'stylesheet', 'size']) if (key in note) item[key] = note[key];
      }
      // A component with a stylesheet carries the trap the missing-stylesheet lint rule is named after.
      if (item.stylesheet && !item.traps?.some((t) => t.id === 'missing-stylesheet')) {
        item.traps = [{ id: 'missing-stylesheet', text: `Without ${item.stylesheet}, imported once at the app's root, it renders unstyled.` }, ...(item.traps ?? [])];
      }
      // Every ui component says what it is to assistive technology, what the keyboard does and how to use it.
      if (dir === 'react-hooklink-ui' && kind === 'component') {
        const lacking = ['role', 'keyboard', 'example'].filter((k) => !item[k]);
        if (lacking.length) problems.push(`spec/notes/${dir}.json needs ${lacking.join(', ')} for ${name}`);
      }
      const key = `${entry.import} ${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      exportsOut.push(item);
    }
  }

  for (const [name, note] of Object.entries(notes)) {
    if (name.startsWith('$')) continue;
    if (note.size && notes.$size && note.size.budget > notes.$size.budget && !note.size.reason) problems.push(`spec/notes/${dir}.json raises ${name}'s size budget without a reason`);
    if (!exportsOut.some((e) => e.name === name)) problems.push(`spec/notes/${dir}.json has notes for "${name}", which ${pkg.name} does not export`);
  }
  for (const [imp, names] of Object.entries(native)) {
    if (imp.startsWith('$') || !(imp === pkg.name || imp.startsWith(`${pkg.name}/`))) continue;
    for (const name of Object.keys(names)) {
      if (!exportsOut.some((e) => e.import === imp && e.name === name)) problems.push(`spec/notes/react-native.json lists ${imp} ${name}, which isn't exported there`);
    }
  }
  exportsOut.sort((a, b) => a.import.localeCompare(b.import) || a.name.localeCompare(b.name));
  // Every import path an app may use, code and stylesheets: anything else is a deep import.
  const entryPaths = [
    ...new Set([
      ...Object.keys(pkg.exports ?? {})
        .filter((sub) => sub !== './package.json' && !sub.includes('*'))
        .map((sub) => (sub === '.' ? pkg.name : `${pkg.name}/${sub.slice(2)}`)),
      ...list.filter((e) => e.each).map((e) => e.import),
    ]),
  ].sort();
  const spec = { specVersion: SPEC_VERSION, package: pkg.name, version: pkg.version, entries: entryPaths, exports: exportsOut };
  // An export taken out before a major release because it had to be (STABILITY.md), with the reason.
  if (Array.isArray(notes.$removed) && notes.$removed.length) {
    spec.removed = notes.$removed;
    for (const r of notes.$removed) if (exportsOut.some((e) => e.name === r.name && e.import === r.import)) problems.push(`spec/notes/${dir}.json lists ${r.name} from ${r.import} as removed, but it is still exported`);
  }
  const schema = JSON.parse(readFileSync(join(ROOT, 'spec', 'schema.json'), 'utf8'));
  problems.push(...validate(schema, spec).map((e) => `${dir}/docs/spec.json: ${e}`));
  return { spec, problems };
}

async function main() {
  const check = process.argv.includes('--check');
  const at = process.argv.indexOf('--only');
  const only = at >= 0 ? (process.argv[at + 1] ?? '').split(',').filter(Boolean) : PACKAGES;
  for (const dir of only) if (!PACKAGES.includes(dir)) throw new Error(`--only takes package folders (${PACKAGES.join(', ')}), not "${dir}"`);
  const { default: ts } = await import('typescript');
  const problems = [];
  const written = [];
  for (const dir of only) {
    const { spec, problems: found } = await buildSpec(dir, ts);
    problems.push(...found);
    if (!spec) continue;
    const path = join(ROOT, dir, 'docs', 'spec.json');
    const text = `${JSON.stringify(spec, null, 2)}\n`;
    const now = existsSync(path) ? readFileSync(path, 'utf8') : null;
    if (now === text) continue;
    if (check) problems.push(`${dir}/docs/spec.json is out of date; build the packages and run node scripts/spec.mjs`);
    else {
      writeFileSync(path, text);
      written.push(dir);
    }
  }
  if (problems.length) {
    console.error(problems.map((p) => `- ${p}`).join('\n'));
    process.exit(1);
  }
  if (check || !written.length) console.log(only.length === 1 ? `${only[0]}/docs/spec.json is up to date.` : 'The specs are up to date.');
  else console.log(`Wrote docs/spec.json in ${written.join(', ')}.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
