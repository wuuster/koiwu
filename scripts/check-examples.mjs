// Checks the examples in each package's docs/spec.json, which agents copy:
//   1. every runtime export has one;
//   2. each type-checks on its own, as a module of its own;
//   3. each passes the Hooklink lint rules;
//   4. each can be imported and, if it has a default export, rendered on a server.
//
// Build the packages first: the examples are checked against what an app gets from dist/.
//
//   node scripts/check-examples.mjs
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PACKAGES } from './spec.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// Inside the repository, so the packages and React resolve as they would in an app.
const WORK = join(ROOT, 'node_modules', '.cache', 'hooklink-examples');

const { default: ts } = await import('typescript');
const { ESLint } = await import('eslint');
const { default: tsParser } = await import('@typescript-eslint/parser');
const { default: hooklink } = await import('../eslint-plugin-hooklink/src/index.js');

const problems = [];
const examples = [];
for (const dir of PACKAGES) {
  const spec = JSON.parse(readFileSync(join(ROOT, dir, 'docs', 'spec.json'), 'utf8'));
  for (const item of spec.exports) {
    // A type needs no example, but one it has is checked like the rest.
    if (item.kind === 'type' && !item.example) continue;
    const sub = item.import.slice(spec.package.length + 1);
    const id = `${item.import} ${item.name}`;
    if (!item.example) problems.push(`${id} has no example`);
    // In its own folder, since UseSavedView and useSavedView are one file name on macOS and Windows.
    else examples.push({ id, kind: item.kind, code: item.example, path: join(dir, sub, item.kind === 'type' ? 'types' : '', item.name) });
  }
}

rmSync(WORK, { recursive: true, force: true });
const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

// 2. Types.
const env = join(WORK, 'env.d.ts');
write(env, "declare module '*.css';\n");
const sources = new Map(examples.map((e) => [join(WORK, `${e.path}.tsx`), e]));
for (const [file, e] of sources) write(file, `${e.code}\n`);
const program = ts.createProgram([env, ...sources.keys()], {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  moduleDetection: ts.ModuleDetectionKind.Force,
  lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
  jsx: ts.JsxEmit.ReactJSX,
  types: [],
  strict: true,
  skipLibCheck: true,
  noEmit: true,
});
for (const d of ts.getPreEmitDiagnostics(program)) {
  const line = d.file ? d.file.getLineAndCharacterOfPosition(d.start).line + 1 : 0;
  const who = sources.get(d.file?.fileName)?.id ?? d.file?.fileName ?? 'TypeScript';
  problems.push(`${who}, line ${line}: ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`);
}

// 3. The lint rules the packages ship.
const eslint = new ESLint({
  cwd: ROOT,
  overrideConfigFile: true,
  overrideConfig: [
    { files: ['**/*.tsx'], languageOptions: { parser: tsParser, parserOptions: { ecmaFeatures: { jsx: true } } } },
    hooklink.configs.recommended,
  ],
});
for (const e of examples) {
  const [result] = await eslint.lintText(e.code, { filePath: join(ROOT, 'spec', 'examples', `${e.path}.tsx`) });
  for (const m of result.messages) problems.push(`${e.id}, line ${m.line}: ${m.message}`);
}

// 4. Importing each, and rendering it, on a server: no window, document or storage.
const { createElement } = await import('react');
const { renderToString } = await import('react-dom/server');
let rendered = 0;
for (const e of examples) {
  const js = ts.transpileModule(e.code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const file = join(WORK, `${e.path}.mjs`);
  write(file, js.replace(/^import ['"][^'"]+\.css['"];.*$/gm, ''));
  try {
    const module = await import(pathToFileURL(file).href);
    if (typeof module.default === 'function') {
      renderToString(createElement(module.default));
      rendered++;
    }
  } catch (error) {
    problems.push(`${e.id} fails on a server: ${error.message.split('\n')[0]}`);
  }
}

if (problems.length) {
  console.error(problems.map((p) => `- ${p}`).join('\n'));
  process.exit(1);
}
console.log(`${examples.length} examples: all type-check, pass the lint rules and load on a server; ${rendered} render there.`);
// An example may leave a timer running.
process.exit(0);
