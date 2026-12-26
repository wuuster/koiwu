// Keeps @koiwu/react-hooklink free of dependencies: React is its only peer, and nothing else is installed with it
// or bundled into it.
//
//   node scripts/check-core-deps.mjs
//
// It fails when core's package.json lists any dependency, an optional or bundled one, or a peer other than React;
// when its source (tests aside) imports any module but React and its own files, since tsup would bundle that
// code in; and, when core is built, when dist/ imports anything but React.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CORE = join(ROOT, 'react-hooklink');
export const ALLOWED = new Set(['react', 'react/jsx-runtime', 'react/jsx-dev-runtime']);
const TEST = /(?:\.test\.[cm]?[jt]sx?$|(?:^|\/)(?:test-support|__tests__)\/)/;

/** The modules a file imports, read from its syntax, so code in comments (such as @example) doesn't count. */
export function importsOf(ts, file, text) {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const found = [];
  const visit = (node) => {
    if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      // A type-only import leaves nothing in the built code.
      const typeOnly = ts.isImportDeclaration(node) ? node.importClause?.isTypeOnly : node.isTypeOnly;
      if (!typeOnly) found.push(node.moduleSpecifier.text);
    } else if (ts.isCallExpression(node) && node.arguments.length && ts.isStringLiteral(node.arguments[0])) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require')) found.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
}

export function problemsInPackage(pkg) {
  const problems = [];
  for (const field of ['dependencies', 'optionalDependencies', 'bundleDependencies', 'bundledDependencies']) {
    const value = pkg[field];
    const names = Array.isArray(value) ? value : Object.keys(value ?? {});
    if (names.length) problems.push(`package.json lists ${field}: ${names.join(', ')}. Core has no dependencies.`);
  }
  const peers = Object.keys(pkg.peerDependencies ?? {}).filter((name) => name !== 'react');
  if (peers.length) problems.push(`package.json lists peers other than react: ${peers.join(', ')}.`);
  return problems;
}

export const isAllowed = (spec) => spec.startsWith('.') || spec.startsWith('/') || ALLOWED.has(spec);

const files = (dir, test) =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((entry) => {
        const path = join(dir, entry);
        return statSync(path).isDirectory() ? files(path, test) : test(path) ? [path] : [];
      })
    : [];

async function main() {
  const { default: ts } = await import('typescript');
  const problems = problemsInPackage(JSON.parse(readFileSync(join(CORE, 'package.json'), 'utf8')));
  const sources = files(join(CORE, 'src'), (p) => /\.[cm]?tsx?$/.test(p) && !/\.d\.ts$/.test(p) && !TEST.test(relative(CORE, p)));
  for (const file of sources) {
    for (const spec of importsOf(ts, file, readFileSync(file, 'utf8'))) {
      if (!isAllowed(spec)) problems.push(`${relative(ROOT, file)} imports '${spec}'. Core may import React and its own files only; anything else would be bundled into it.`);
    }
  }
  const built = files(join(CORE, 'dist'), (p) => /\.[cm]?js$/.test(p));
  for (const file of built) {
    for (const spec of importsOf(ts, file, readFileSync(file, 'utf8'))) {
      if (!isAllowed(spec)) problems.push(`${relative(ROOT, file)} imports '${spec}'.`);
    }
  }
  if (problems.length) {
    console.error(`Core is no longer free of dependencies:\n${problems.map((p) => `- ${p}`).join('\n')}`);
    process.exit(1);
  }
  console.log(`Core has no dependencies: ${sources.length} source files${built.length ? ` and ${built.length} built files` : ''} import React and their own files only.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
