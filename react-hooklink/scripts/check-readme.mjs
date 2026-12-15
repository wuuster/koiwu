// Type checks and lints every tsx example in README.md against the built
// package, so an example that stops compiling fails the checks. Run
// `npm run build` first.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = `${root}.readme-check`;
const readme = readFileSync(`${root}README.md`, 'utf8');

// Each example is named after the "### heading" above it, so errors say where to look.
const examples = [];
const counts = new Map();
for (const match of readme.matchAll(/```tsx\n([\s\S]*?)```/g)) {
  const headings = [...readme.slice(0, match.index).matchAll(/^###? (.+)$/gm)];
  const name = (headings.at(-1)?.[1] ?? 'example').replace(/[^\w]+/g, '-');
  const count = (counts.get(name) ?? 0) + 1;
  counts.set(name, count);
  examples.push({ file: `${name}${count > 1 ? `-${count}` : ''}.tsx`, code: match[1] });
}
if (examples.length === 0) {
  console.error('README.md has no tsx examples to check.');
  process.exit(1);
}

rmSync(dir, { recursive: true, force: true });
mkdirSync(dir);

function run(args) {
  const result = spawnSync('npx', ['--no-install', ...args], { cwd: root, stdio: 'inherit' });
  return result.status === 0;
}

function check() {
  try {
    for (const { file, code } of examples) writeFileSync(`${dir}/${file}`, code);
    // Listed one by one: a wildcard skips the folder, because its name starts with a dot.
    writeFileSync(
      `${dir}/tsconfig.json`,
      JSON.stringify({ extends: '../tsconfig.json', files: examples.map(({ file }) => file) }),
    );
    // useAsync takes a dependency list, like the React hooks the rule already knows.
    writeFileSync(
      `${dir}/eslint.config.js`,
      `import base from '../eslint.config.js';
export default [...base, { rules: { 'react-hooks/exhaustive-deps': ['warn', { additionalHooks: '(useAsync)' }] } }];
`,
    );

    return (
      run(['tsc', '-p', `${dir}/tsconfig.json`, '--noEmit']) &&
      run(['eslint', '-c', `${dir}/eslint.config.js`, '--max-warnings', '0', dir])
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const passed = check();

if (!passed) {
  console.error('\nA README example does not type check or lint.');
  process.exit(1);
}
console.log(`${examples.length} README examples type check and lint clean.`);
