// Type checks and lints every tsx example in README.md, AGENTS.md and the hand-written pages in docs/
// against the built package, so an example that stops compiling fails the checks. The generated pages in
// docs/ are copies of README sections, so they are covered by the README. Run `npm run build` first.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const dir = `${root}.readme-check`;
const GENERATED = '<!-- Generated from README.md';

function markdownFiles(folder, prefix = '') {
  if (!existsSync(folder)) return [];
  const out = [];
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    const rel = `${prefix}${entry.name}`;
    if (entry.isDirectory()) out.push(...markdownFiles(`${folder}/${entry.name}`, `${rel}/`));
    else if (entry.name.endsWith('.md')) out.push(`docs/${rel}`);
  }
  return out;
}

const sources = ['README.md', 'AGENTS.md', ...markdownFiles(`${root}docs`)].filter((file) => {
  if (!existsSync(`${root}${file}`)) return false;
  return !readFileSync(`${root}${file}`, 'utf8').startsWith(GENERATED);
});

// Each example is named after its file and the "### heading" above it, so errors say where to look.
const examples = [];
const counts = new Map();
for (const source of sources) {
  const text = readFileSync(`${root}${source}`, 'utf8');
  const prefix = source === 'README.md' ? '' : `${source.replace(/\.md$/, '').replace(/[^\w]+/g, '-')}--`;
  for (const match of text.matchAll(/```tsx\n([\s\S]*?)```/g)) {
    const headings = [...text.slice(0, match.index).matchAll(/^###? (.+)$/gm)];
    const name = prefix + (headings.at(-1)?.[1] ?? 'example').replace(/[^\w]+/g, '-');
    const count = (counts.get(name) ?? 0) + 1;
    counts.set(name, count);
    examples.push({ file: `${name}${count > 1 ? `-${count}` : ''}.tsx`, code: match[1] });
  }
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
  console.error('\nAn example in the README, AGENTS.md or docs/ does not type check or lint.');
  process.exit(1);
}
console.log(`${examples.length} examples from ${sources.join(', ')} type check and lint clean.`);
