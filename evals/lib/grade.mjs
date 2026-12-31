// Grades one finished app against one task. A task passes only when all three checks pass:
//   1. types:   tsc --strict over src/, with the grader's own tsconfig (the agent may have changed the app's)
//   2. tests:   the task's hidden tests, copied in only now, run with the grader's own Vitest config
//   3. imports: src/ imports the Hooklink names (and stylesheets) the task is about
// Usage: node evals/lib/grade.mjs <app folder> <task id>
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listFiles, loadTasks, run } from './common.mjs';

const GRADE_DIR = '.grade';

const tsconfig = {
  compilerOptions: {
    target: 'ES2022',
    lib: ['ES2022', 'DOM', 'DOM.Iterable'],
    module: 'ESNext',
    moduleResolution: 'Bundler',
    jsx: 'react-jsx',
    strict: true,
    noUncheckedIndexedAccess: true,
    isolatedModules: true,
    skipLibCheck: true,
    noEmit: true,
    types: ['vite/client'],
  },
  include: ['../src'],
  exclude: ['../src/**/*.test.ts', '../src/**/*.test.tsx'],
};

const vitestConfig = (root) => `import { defineConfig } from 'vitest/config';

export default defineConfig({
  root: ${JSON.stringify(root)},
  test: {
    environment: 'jsdom',
    include: ['${GRADE_DIR}/**/*.test.{ts,tsx}'],
    setupFiles: ['${GRADE_DIR}/setup.ts'],
    testTimeout: 20000,
    pool: 'forks',
  },
});
`;

/** Named imports and side-effect imports from @koiwu packages in the app's own source. */
export function collectImports(appDir) {
  const names = new Map(); // from -> Set(names)
  const bare = new Set();
  for (const rel of listFiles(join(appDir, 'src'))) {
    if (!/\.(m?[jt]sx?)$/.test(rel) || /\.test\.[jt]sx?$/.test(rel)) continue;
    const code = readFileSync(join(appDir, 'src', rel), 'utf8');
    for (const m of code.matchAll(/import\s+(type\s+)?([\w\s{},*$]*?)\s+from\s+['"](@koiwu\/[^'"]+)['"]/g)) {
      if (m[1]) continue;
      const set = names.get(m[3]) ?? new Set();
      const braces = m[2].match(/\{([\s\S]*)\}/);
      if (braces) {
        for (const part of braces[1].split(',')) {
          const clean = part.trim().replace(/^type\s+/, '');
          if (!clean || part.trim().startsWith('type ')) continue;
          set.add(clean.split(/\s+as\s+/)[0].trim());
        }
      }
      names.set(m[3], set);
    }
    for (const m of code.matchAll(/import\s+['"](@koiwu\/[^'"]+)['"]/g)) bare.add(m[1]);
    for (const m of code.matchAll(/export\s+\{([^}]*)\}\s+from\s+['"](@koiwu\/[^'"]+)['"]/g)) {
      const set = names.get(m[2]) ?? new Set();
      for (const part of m[1].split(',')) if (part.trim()) set.add(part.trim().split(/\s+as\s+/)[0]);
      names.set(m[2], set);
    }
  }
  return { names, bare };
}

export function checkImports(appDir, task) {
  const { names, bare } = collectImports(appDir);
  const problems = [];
  for (const { from, names: wanted, anyOf } of task.requires ?? []) {
    const have = names.get(from) ?? new Set();
    for (const name of wanted ?? []) if (!have.has(name)) problems.push(`does not import ${name} from ${from}`);
    if (anyOf && !anyOf.some((name) => have.has(name))) problems.push(`imports none of ${anyOf.join(', ')} from ${from}`);
  }
  for (const spec of task.requiresImports ?? []) if (!bare.has(spec)) problems.push(`does not import ${spec}`);
  for (const { pattern, why } of task.forbid ?? []) {
    const re = new RegExp(pattern);
    for (const rel of listFiles(join(appDir, 'src'))) {
      if (/\.test\.[jt]sx?$/.test(rel)) continue;
      if (re.test(readFileSync(join(appDir, 'src', rel), 'utf8'))) problems.push(`src/${rel}: ${why}`);
    }
  }
  return { pass: problems.length === 0, problems };
}

const tail = (text, n = 4000) => (text.length > n ? `…${text.slice(-n)}` : text);

/** Whether an app's src/ type checks under the grader's tsconfig, for a run that has no task tests to grade it. */
export async function typeCheck(appDir) {
  const grading = join(appDir, GRADE_DIR);
  rmSync(grading, { recursive: true, force: true });
  mkdirSync(grading, { recursive: true });
  writeFileSync(join(grading, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2));
  const types = await run(join(appDir, 'node_modules', '.bin', 'tsc'), ['-p', join(grading, 'tsconfig.json')], { cwd: appDir, timeoutMs: 180_000 });
  rmSync(grading, { recursive: true, force: true });
  return types.code === 0;
}

export async function grade(appDir, task) {
  const grading = join(appDir, GRADE_DIR);
  rmSync(grading, { recursive: true, force: true });
  mkdirSync(grading, { recursive: true });
  cpSync(join(task.dir, 'hidden'), grading, { recursive: true });
  if (!existsSync(join(grading, 'setup.ts'))) cpSync(join(task.dir, '..', '..', 'lib', 'setup.ts'), join(grading, 'setup.ts'));
  writeFileSync(join(grading, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2));
  writeFileSync(join(grading, 'vitest.config.mjs'), vitestConfig(appDir));

  const bin = (name) => join(appDir, 'node_modules', '.bin', name);
  // tsc emits nothing, so Vitest can read the same sources while it runs. Wait for both diagnostics.
  const [types, tests] = await Promise.all([
    run(bin('tsc'), ['-p', join(grading, 'tsconfig.json')], { cwd: appDir, timeoutMs: 180_000 }),
    run(bin('vitest'), ['run', '--config', join(grading, 'vitest.config.mjs'), '--reporter', 'dot'], {
      cwd: appDir,
      timeoutMs: 300_000,
      env: { ...process.env, CI: '1', NODE_ENV: 'test' },
    }),
  ]);
  const imports = checkImports(appDir, task);
  rmSync(grading, { recursive: true, force: true });

  const checks = {
    types: { pass: types.code === 0, output: types.code === 0 ? '' : tail(types.stdout + types.stderr) },
    tests: { pass: tests.code === 0, output: tests.code === 0 ? '' : tail(tests.stdout + tests.stderr) },
    imports,
  };
  return { pass: checks.types.pass && checks.tests.pass && checks.imports.pass, checks };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [appDir, id] = process.argv.slice(2);
  const task = loadTasks().find((t) => t.id === id);
  if (!appDir || !task) {
    console.error('Usage: node evals/lib/grade.mjs <app folder> <task id>');
    process.exit(2);
  }
  const result = await grade(resolve(appDir), task);
  for (const [name, check] of Object.entries(result.checks)) {
    console.log(`${check.pass ? 'pass' : 'FAIL'}  ${name}`);
    if (!check.pass) console.log(check.output ?? check.problems.join('\n'));
  }
  process.exit(result.pass ? 0 : 1);
}
