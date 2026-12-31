import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { defineConfig } from 'tsup';

// Besides the main entry, each module that src/index.ts takes values from gets an import path of its own, so an
// app whose bundler keeps unused code (React Native's Metro) can load one hook: `@koiwu/react-hooklink/useDebounce`.
// Each path re-exports exactly what src/index.ts takes from that module, no more, so its helpers stay private.
// The small files that say so are written to .each/ on every build (git ignores that folder), and the built code
// is in dist/each/, with the code they share split into chunks.
const index = readFileSync('src/index.ts', 'utf8');
const modules = [...index.matchAll(/^export (\{[^}]*\}) from '\.\/([^']+)';/gm)].map((m) => ({ names: m[1], file: m[2] }));
// The file is inspect.ts; its export, and so its path, is inspector.
const pathName = (file: string) => (file === 'inspect' ? 'inspector' : file);

// The types index.ts takes from a module go along with each path whose code uses that module, so that
// `HookOptions` can be imported beside the hook it belongs to.
const types = [...index.matchAll(/^export type (\{[^}]*\}) from '\.\/([^']+)';/gm)].map((m) => ({ names: m[1], file: m[2] }));
const source = (file: string) => readFileSync(['ts', 'tsx'].map((ext) => `src/${file}.${ext}`).find((path) => existsSync(path))!, 'utf8');

const stubs = '.each';
rmSync(stubs, { recursive: true, force: true });
mkdirSync(stubs, { recursive: true });
writeFileSync(`${stubs}/.gitignore`, '*\n');
const each: Record<string, string> = {};
for (const { names, file } of modules) {
  const code = source(file);
  const lines = types.filter((t) => t.file === file || code.includes(`from './${t.file}'`)).map((t) => `export type ${t.names} from '../src/${t.file}';\n`);
  writeFileSync(`${stubs}/${pathName(file)}.ts`, `export ${names} from '../src/${file}';\n${lines.join('')}`);
  each[`each/${pathName(file)}`] = `${stubs}/${pathName(file)}.ts`;
}

export default defineConfig({
  entry: { index: 'src/index.ts', ...each },
  format: ['esm'],
  dts: true,
  sourcemap: false, // maps held the source again: a third of the download, and most of what a search of node_modules found
  clean: true,
  splitting: true,
});
