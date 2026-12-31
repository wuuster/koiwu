// Builds each package's docs/spec.json: every export with its kind, import path, signature, summary, example,
// docs page, and the traps and review notes written by hand in spec/notes/<package>.json. A complete example in
// spec/examples/ replaces a doc comment's; scripts/check-examples.mjs type-checks and runs them. See spec/README.md.
//
//   node scripts/spec.mjs            write docs/spec.json in every package
//   node scripts/spec.mjs --check    fail if a spec is out of date, invalid, or a note names an export that isn't there
//   node scripts/spec.mjs --only react-hooklink,react-hooklink-ui    the same, for some packages (the pre-commit hook uses this)
//   node scripts/spec.mjs --baseline ../checkout    write spec/baseline/ from another checkout's built packages: what
//                                                   scripts/spec-diff.mjs compares with where a branch has no spec
//
// It reads the type declarations in each package's dist/, which is what an app gets from npm, so build the
// packages first (core and data before ui and ai, as CI does).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { apiDoc } from './api-doc.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const SPEC_VERSION = 1;
export const PACKAGES = ['react-hooklink', 'react-hooklink-ui', 'react-hooklink-data', 'react-hooklink-ai'];

/**
 * The import paths of a package that hold code, with the declaration file each one points to. A pattern such as
 * `"./*": { "types": "./dist/each/*.d.ts" }` gives one path per built file, so it needs the package's folder (`dir`,
 * relative to the repository) to list them; those paths are marked `each`, as they repeat exports of the main entry.
 */
export function entries(pkg, dir, root = ROOT) {
  const out = [];
  for (const [sub, target] of Object.entries(pkg.exports ?? {})) {
    if (typeof target !== 'object' || !target.import || !target.types) continue;
    if (!sub.includes('*')) {
      out.push({ import: sub === '.' ? pkg.name : `${pkg.name}/${sub.slice(2)}`, sub, types: target.types });
      continue;
    }
    const [before, after] = target.types.split('*');
    const folder = join(root, dir ?? '', before);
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

/** A summary for a type that only serves one export and has no doc comment, such as `FieldProps` for `Field`. */
export function derivedSummary(name, runtime) {
  const owner = (base) => (runtime.has(base) ? base : runtime.has(`use${base}`) ? `use${base}` : undefined);
  if (/^Use[A-Z]/.test(name) && runtime.has(`use${name.slice(3)}`)) return `What use${name.slice(3)} returns.`;
  const texts = {
    Props: (of) => `The props of ${of}.`,
    Options: (of) => `The options of ${of}.`,
    Part: (of) => `The parts of ${of} that classNames can style.`,
    Labels: (of) => `The words ${of} says, for replacing them.`,
  };
  for (const [suffix, text] of Object.entries(texts)) {
    const of = name.endsWith(suffix) && owner(name.slice(0, -suffix.length));
    if (of) return text(of);
  }
  return undefined;
}

/** `@example` text without its code fence. */
export function exampleCode(text) {
  const m = /```[a-z]*\n([\s\S]*?)\n?```/.exec(text);
  return (m ? m[1] : text).replace(/\s+$/, '');
}

/**
 * The complete example kept for an export in spec/examples/, if there is one:
 * `<package>/<entry>/<Export>.tsx` for an export of its own path, or `<package>/<Export>.tsx`. `.ts` works too.
 */
export function exampleFile(dir, sub, name, examples = join(ROOT, 'spec', 'examples')) {
  for (const folder of sub ? [join(dir, sub), dir] : [dir]) {
    for (const ext of ['tsx', 'ts']) {
      const file = join(examples, folder, `${name}.${ext}`);
      // Exact case only: on macOS and Windows, UseTextStream.tsx would also find useTextStream.tsx.
      if (existsSync(file) && readdirSync(join(examples, folder)).includes(`${name}.${ext}`)) return file;
    }
  }
  return undefined;
}

/** Every file under a folder. */
const filesUnder = (folder) =>
  existsSync(folder)
    ? readdirSync(folder, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? filesUnder(join(folder, e.name)) : [join(folder, e.name)]))
    : [];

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

async function buildSpec(dir, ts, lintRules, from = ROOT) {
  const pkg = JSON.parse(readFileSync(join(from, dir, 'package.json'), 'utf8'));
  const notesFile = join(ROOT, 'spec', 'notes', `${dir}.json`);
  const notes = existsSync(notesFile) ? JSON.parse(readFileSync(notesFile, 'utf8')) : {};
  const native = JSON.parse(readFileSync(join(ROOT, 'spec', 'notes', 'react-native.json'), 'utf8'));
  const problems = [];
  const list = entries(pkg, dir, from);
  for (const e of list) if (e.missing) problems.push(`${dir}: ${join(dir, e.types)} matches no file; build the package first`);
  const files = list.filter((e) => !e.missing).map((e) => join(from, dir, e.types));
  for (const f of files) if (!existsSync(f)) problems.push(`${dir}: ${f.slice(ROOT.length + 1)} is missing; build the package first`);
  if (problems.length) return { problems };

  const program = ts.createProgram(files, { module: ts.ModuleKind.ESNext, moduleResolution: ts.ModuleResolutionKind.Bundler, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, strict: true, skipLibCheck: true, noEmit: true });
  const checker = program.getTypeChecker();
  const exportsOut = [];
  const seen = new Set();
  const examplesUsed = new Set();
  const forApi = [];

  for (const entry of list) {
    const source = program.getSourceFile(join(from, dir, entry.types));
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
          // a class's private members are its own business, and were most of its text
          if (ts.isClassDeclaration(d)) {
            for (const m of d.members) if (ts.getCombinedModifierFlags(m) & ts.ModifierFlags.Private || (m.name && ts.isPrivateIdentifier(m.name))) text = text.replace(m.getFullText(), '');
          }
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
      const file = exampleFile(dir, entry.import.slice(pkg.name.length + 1), name);
      if (file) {
        item.example = readFileSync(file, 'utf8').replace(/\r\n/g, '\n').replace(/\s+$/, '');
        examplesUsed.add(file);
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
      forApi.push({ name, kind, import: entry.import, symbol, item });
    }
  }

  for (const [name, note] of Object.entries(notes)) {
    if (name.startsWith('$')) continue;
    if (note.size && notes.$size && note.size.budget > notes.$size.budget && !note.size.reason) problems.push(`spec/notes/${dir}.json raises ${name}'s size budget without a reason`);
    if (!exportsOut.some((e) => e.name === name)) problems.push(`spec/notes/${dir}.json has notes for "${name}", which ${pkg.name} does not export`);
  }
  for (const file of filesUnder(join(ROOT, 'spec', 'examples', dir))) {
    if (!examplesUsed.has(file)) problems.push(`${relative(ROOT, file)} is the example of nothing ${pkg.name} exports`);
  }
  for (const [imp, names] of Object.entries(native)) {
    if (imp.startsWith('$') || !(imp === pkg.name || imp.startsWith(`${pkg.name}/`))) continue;
    for (const name of Object.keys(names)) {
      if (!exportsOut.some((e) => e.import === imp && e.name === name)) problems.push(`spec/notes/react-native.json lists ${imp} ${name}, which isn't exported there`);
    }
  }
  // Every export that exists at runtime says how it is reviewed, how it behaves on a server and on React Native,
  // and whether it has traps or handles anything sensitive. An empty list means it was looked at and has none:
  // a new export fails here until someone says.
  const none = { traps: notes.$noTraps ?? [], sensitive: notes.$notSensitive ?? [] };
  const listName = { traps: '$noTraps', sensitive: '$notSensitive' };
  const missing = new Set();
  for (const item of exportsOut) {
    if (item.kind === 'type') continue;
    for (const [field, names] of Object.entries(none)) {
      const given = Boolean(notes[item.name]?.[field]);
      if (given === names.includes(item.name)) {
        missing.add(given ? `lists ${item.name} in ${listName[field]} and also gives it ${field}` : `must give ${item.name} ${field}, or list it in ${listName[field]}`);
      }
      item[field] ??= [];
    }
    if (!item.review) missing.add(`needs review for ${item.name}`);
    if (!item.serverRendering) missing.add(`needs serverRendering for ${item.name}`);
    if (!item.platforms?.reactNative) problems.push(`spec/notes/react-native.json needs ${item.import} ${item.name}`);
  }
  // How much a trap matters: what the lint plugin's recommended set does about it.
  for (const item of exportsOut) {
    if (!item.traps) continue;
    item.traps = item.traps.map((trap) => {
      const rule = `hooklink/${trap.id}`;
      const severity = lintRules[rule];
      return { ...trap, level: severity === 'error' ? 'required' : severity ? 'recommended' : 'advisory', ...(severity && { rule }) };
    });
  }
  problems.push(...[...missing].map((m) => `spec/notes/${dir}.json ${m}`));
  for (const [field, names] of Object.entries(none)) {
    for (const name of names) if (!exportsOut.some((e) => e.name === name && e.kind !== 'type')) problems.push(`spec/notes/${dir}.json lists "${name}" in ${listName[field]}, which ${pkg.name} does not export`);
  }
  const runtime = new Set(exportsOut.filter((e) => e.kind !== 'type').map((e) => e.name));
  for (const item of exportsOut) {
    if (item.summary) continue;
    const summary = derivedSummary(item.name, runtime);
    if (summary) item.summary = summary;
    else problems.push(`${dir}: ${item.name} has no summary; give it a doc comment, or one in spec/notes/${dir}.json`);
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
  const items = forApi.filter((e) => !exportsOut.some((o) => o.name === e.name && o.import === pkg.name && e.import !== pkg.name)).map(({ item, ...e }) => ({ ...e, summary: item.summary }));
  const api = apiDoc({ ts, checker, program, dist: join(from, dir, 'dist') + '/', pkg, items });
  return { spec, api, problems };
}

// One export to a line. Indented, the file is a sixth larger; on one line, a search in it would return all of it.
const lines = (spec) => {
  const one = (value) => (Array.isArray(value) ? `[\n${value.map((item) => JSON.stringify(item)).join(',\n')}\n]` : JSON.stringify(value));
  return `{\n${Object.entries(spec).map(([key, value]) => `${JSON.stringify(key)}: ${one(value)}`).join(',\n')}\n}\n`;
};

async function main() {
  const check = process.argv.includes('--check');
  const at = process.argv.indexOf('--only');
  const only = at >= 0 ? (process.argv[at + 1] ?? '').split(',').filter(Boolean) : PACKAGES;
  for (const dir of only) if (!PACKAGES.includes(dir)) throw new Error(`--only takes package folders (${PACKAGES.join(', ')}), not "${dir}"`);
  const { default: ts } = await import('typescript');
  const { default: lint } = await import('../eslint-plugin-hooklink/src/index.js');
  const problems = [];
  const written = [];
  const at2 = process.argv.indexOf('--baseline');
  if (at2 >= 0) {
    const from = resolve(process.argv[at2 + 1] ?? '.');
    mkdirSync(join(ROOT, 'spec', 'baseline'), { recursive: true });
    for (const dir of only) {
      // Only the API is kept, so the notes, which describe this checkout, don't matter.
      const { spec, problems: found } = await buildSpec(dir, ts, {}, from);
      if (!spec) throw new Error(found.join('\n'));
      const api = { package: spec.package, version: spec.version, entries: spec.entries, exports: spec.exports.map(({ name, kind, import: path, status, signature }) => ({ name, kind, import: path, status, signature })) };
      writeFileSync(join(ROOT, 'spec', 'baseline', `${dir}.json`), `${JSON.stringify(api, null, 2)}\n`);
      console.log(`spec/baseline/${dir}.json: ${spec.package} ${spec.version}, ${api.exports.length} exports.`);
    }
    return;
  }
  for (const dir of only) {
    const { spec, api, problems: found } = await buildSpec(dir, ts, lint.configs.recommended.rules);
    problems.push(...found);
    if (!spec) continue;
    for (const [file, text] of [['spec.json', lines(spec)], ['api.md', api]]) {
      const path = join(ROOT, dir, 'docs', file);
      const now = existsSync(path) ? readFileSync(path, 'utf8') : null;
      if (now === text) continue;
      if (check) problems.push(`${dir}/docs/${file} is out of date; build the packages and run node scripts/spec.mjs`);
      else {
        writeFileSync(path, text);
        if (!written.includes(dir)) written.push(dir);
      }
    }
  }
  if (problems.length) {
    console.error(problems.map((p) => `- ${p}`).join('\n'));
    process.exit(1);
  }
  if (check || !written.length) console.log(only.length === 1 ? `${only[0]}/docs/spec.json is up to date.` : 'The specs are up to date.');
  else console.log(`Wrote docs/spec.json and docs/api.md in ${written.join(', ')}.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
