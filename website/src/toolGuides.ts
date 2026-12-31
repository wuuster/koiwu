import native from '../.generated/native.json';
import server from '../.generated/server.json';
import type { Guide } from './guides';
import { lintRules } from './lintRules';
import { version, packageVersions } from './versions';

export type ToolGuideName =
  | 'hooklink-init' | 'hooklink-check' | 'github-action' | 'lint-rules' | 'bundle-size' | 'claude-code-plugin'
  | 'spec-file' | 'reviewing' | 'stability' | 'nextjs' | 'react-native';

/** The pages in the sidebar's "Project tools" group. The rest are listed with the other guides. */
export const projectToolNames: ToolGuideName[] = [
  'hooklink-init', 'hooklink-check', 'lint-rules', 'github-action', 'bundle-size', 'claude-code-plugin', 'reviewing', 'spec-file',
];
export const toolGuideNames: ToolGuideName[] = [...projectToolNames, 'nextjs', 'react-native', 'stability'];

const TAG = 'react-hooklink-v' + version;
const BLOB = 'https://github.com/wuuster/koiwu/blob/master/';

const workflow = `# .github/workflows/hooklink.yml
name: Hooklink check
on: pull_request

permissions:
  contents: read

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - uses: actions/setup-node@v7
        with:
          node-version: 22
      - run: npm ci
      - id: hooklink
        uses: wuuster/koiwu/hooklink-check@${TAG}
        with:
          src: src
      - if: always() && steps.hooklink.outputs.report
        uses: actions/upload-artifact@v7
        with:
          name: hooklink-check
          path: \${{ steps.hooklink.outputs.report }}

  comment:
    needs: check
    if: always() && needs.check.result != 'skipped' && needs.check.result != 'cancelled'
    runs-on: ubuntu-latest
    permissions:
      pull-requests: write
    steps:
      - uses: actions/download-artifact@v8
        with:
          name: hooklink-check
      - uses: wuuster/koiwu/hooklink-check/comment@${TAG}`;

const citySearch = `'use client';

import { useState } from 'react';
import { useDebounce } from '@koiwu/react-hooklink';

export function CitySearch() {
  const [text, setText] = useState('');
  const query = useDebounce(text, 300);

  return (
    <>
      <label>
        Search cities
        <input value={text} onChange={(event) => setText(event.target.value)} />
      </label>
      <p>Searching for: {query}</p>
    </>
  );
}`;

const nextPage = `import { TextField } from '@koiwu/react-hooklink-ui/forms';
import { CitySearch } from './city-search';

export default function Page() {
  return (
    <main>
      <CitySearch />
      <TextField label="Name" name="name" />
    </main>
  );
}`;

const nextLayout = `import '@koiwu/react-hooklink-ui/forms.css';
import type { ReactNode } from 'react';

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}`;

const nextTotal = `'use client';

import { useState } from 'react';
import { useDataSource, useDataSummary } from '@koiwu/react-hooklink-data/react';

export function OrderTotal() {
  const [files, setFiles] = useState<File[]>([]);
  const data = useDataSource(files, { columns: { amount: { type: 'decimal', scale: 2 } } });
  const { stats } = useDataSummary(data, 'amount');

  return (
    <>
      <input
        type="file"
        accept=".csv"
        aria-label="Orders file"
        onChange={(event) => setFiles([...(event.target.files ?? [])])}
      />
      <p>Total: {stats?.sum ?? 'none yet'}</p>
    </>
  );
}`;

const nativeForm = `import { Button, TextInput, View } from 'react-native';
import { useForm } from '@koiwu/react-hooklink/useForm';
import { useWatch } from '@koiwu/react-hooklink/useWatch';

export function NameForm() {
  const form = useForm({ initialValues: { name: '' }, onSubmit: (values) => console.log(values) });
  const name = useWatch(form, 'name');

  return (
    <View>
      <TextInput
        accessibilityLabel="Name"
        value={name}
        onChangeText={form.field('name').onChange}
      />
      <Button title="Save" onPress={() => form.submit()} />
    </View>
  );
}`;

const specScript = `import { readFileSync } from 'node:fs';

const path = 'node_modules/@koiwu/react-hooklink/docs/spec.json';
const spec = JSON.parse(readFileSync(path, 'utf8'));
const hook = spec.exports.find((item) => item.name === 'useLocalStorage');

console.log(hook.signature);
for (const trap of hook.traps) console.log('Trap:', trap.text);
for (const line of hook.review) console.log('Review:', line);`;

/** The two configs on the Lint rules page. scripts/lint-examples.mjs runs both, as someone would copy them. */
export const eslintConfig = `// eslint.config.js
import hooklink from '@koiwu/eslint-plugin-hooklink';

export default [
  // ...your other configs
  hooklink.configs.recommended,
];`;

export const eslintStyles = `// eslint.config.js
import hooklink from '@koiwu/eslint-plugin-hooklink';

export default [
  // ...your other configs
  hooklink.configs.recommended,
  {
    settings: {
      hooklink: {
        stylesheets: [
          '@koiwu/react-hooklink-ui/forms.css',
          '@koiwu/react-hooklink-ui/table.css',
        ],
      },
    },
  },
];`;

const names = (list: string[]) => list.map((name) => '`' + name + '`').join(', ');

export const toolGuides: Record<ToolGuideName, Guide> = {
  'hooklink-init': {
    title: 'Set up a project', category: 'Project tools', does: 'connect your coding agents',
    description: 'Run one command to install Hooklink, point your coding agents at its docs, connect the MCP server and turn on the lint rules.',
    lead: 'One command installs Hooklink and connects your coding agents to its docs. It shows every change first and asks before it writes anything.',
    blocks: [
      { type: 'h', text: 'Run it' },
      { type: 'p', text: 'Run this in your project’s folder.' },
      { type: 'command', code: 'npx @koiwu/hooklink-init' },
      { type: 'p', text: 'To see the changes without making any, add `--dry-run`.' },
      { type: 'command', code: 'npx @koiwu/hooklink-init --dry-run' },
      { type: 'h', text: 'What it changes' },
      { type: 'table', head: ['File', 'Change'], rows: [
        ['`package.json`', 'Installs the Hooklink packages you don’t have yet, with your own package manager: npm, pnpm, yarn or bun.'],
        ['`AGENTS.md` and `CLAUDE.md`', 'Adds one line telling agents to read the docs inside each package before using it.'],
        ['`.cursor/rules/hooklink.mdc`', 'The same line, as a Cursor rule that is always on.'],
        ['`.mcp.json`', 'The Hooklink MCP server for Claude Code. VS Code reads this file too.'],
        ['`.cursor/mcp.json`', 'The MCP server for Cursor.'],
        ['`.codex/config.toml`', 'The MCP server for Codex, if the project has a `.codex/` folder or you pass `--codex`.'],
        ['`eslint.config.js`', 'Turns on the recommended lint rules, if the project already uses ESLint.'],
      ] },
      { type: 'p', text: 'In the 1.3 study, Claude Code runs with that line and the bundled docs cost less on average than the 1.2.1 baseline.' },
      { type: 'links', pages: ['agent-evals'] },
      { type: 'h', text: 'Your own content stays' },
      { type: 'list', items: [
        'In `AGENTS.md` and `CLAUDE.md`, it edits only the part between the two `hooklink` comments.',
        'In the JSON files, it edits only the `hooklink` server.',
        'It leaves an ESLint config it can’t edit safely, and prints the lines for you to add.',
        'Running it again on a project that is set up changes nothing.',
      ] },
      { type: 'h', text: 'Options' },
      { type: 'table', head: ['Option', 'What it does'], rows: [
        ['`--packages <list>`', 'Which packages to have: `core`, `ui`, `data`, `ai`, separated by commas. The default is the ones you have, or `core`.'],
        ['`--mcp <kind>`', '`local`, `hosted` or `none`. The default is `local` if you have the AI package, and `hosted` if you don’t.'],
        ['`--codex`, `--no-codex`', 'Add the server for Codex, or leave its config alone.'],
        ['`--no-cursor`', 'Leave out the two Cursor files.'],
        ['`--no-eslint`', 'Leave the ESLint config alone.'],
        ['`--no-install`', 'Write the files but install nothing.'],
        ['`--dry-run`', 'Show the changes and stop.'],
        ['`--yes`', 'Make the changes without asking. CI needs this, since no one is there to answer.'],
        ['`--dry-run --json`', 'Print the plan as JSON for a script to read, and change nothing. Without `--dry-run`, plain text follows the JSON.'],
      ] },
      { type: 'h', text: 'After an upgrade' },
      { type: 'p', text: 'If you use the hosted MCP server, run the command again after you upgrade Hooklink. The server’s address names your versions, so its answers match them.' },
      { type: 'h', text: 'Undo it' },
      { type: 'p', text: 'There is no undo command. The changes are ordinary file edits, so commit your work first and you can revert them with git. By hand, delete the part between the `hooklink` comments, the `hooklink` server in each MCP file, the Cursor rule and the two ESLint lines.' },
      { type: 'links', pages: ['hooklink-check', 'mcp-server', 'lint-rules'] },
    ],
  },
  'hooklink-check': {
    title: 'Check your code', category: 'Project tools', does: 'lint, types and accessibility',
    description: 'Run one command that checks code built with Hooklink: its lint rules, your type check and an accessibility test of a running page.',
    lead: 'One command checks the code that uses Hooklink and says pass or fail. Run it before you commit, or have your coding agent run it when it finishes.',
    blocks: [
      { type: 'h', text: 'Run it' },
      { type: 'command', code: 'npx @koiwu/hooklink-check' },
      { type: 'p', text: 'To test accessibility too, start your app and pass the address of a page.' },
      { type: 'command', code: 'npx @koiwu/hooklink-check --url http://localhost:5173' },
      { type: 'h', text: 'What it checks' },
      { type: 'table', head: ['Step', 'What runs', 'What fails it'], rows: [
        ['Lint', 'The Hooklink rules on `src`', 'Any rule that reports an error'],
        ['Types', 'Your own TypeScript and `tsconfig.json`', 'Any type error'],
        ['Accessibility', 'axe-core on one page, in a real browser', 'A serious or critical problem, or a page that crashes'],
      ] },
      { type: 'p', text: 'It uses the tools your project already has and adds none of them. The accessibility step needs `playwright` and `axe-core` as dev dependencies.' },
      { type: 'h', text: 'Read the result' },
      { type: 'p', text: 'Here, a decimal column was declared without its number of decimal places.' },
      { type: 'code', code: `hooklink check: failed

FAIL    lint: 2 files checked: 1 error, 0 warnings.
        src/totals.ts:4:44 error hooklink/decimal-without-scale: "amount: 'decimal'" gives the column no scale, …
PASS    types: No type errors.
SKIP    accessibility: No page to test. Pass --url with a page of the running app, …` },
      { type: 'list', items: [
        '**PASS**: the step ran and found nothing that fails it.',
        '**FAIL**: something to fix, with the file and line.',
        '**SKIP**: there was nothing to check, such as no `--url`. This doesn’t fail the check.',
        'A step that should run but can’t, such as when axe-core isn’t installed, fails the check. A pass never hides a missing tool.',
      ] },
      { type: 'h', text: 'Warnings' },
      { type: 'p', text: 'Warnings are listed but don’t fail the check. Treat each one as a question: change the code, or know why it is right. To fail on warnings too, add `--strict`.' },
      { type: 'h', text: 'Options' },
      { type: 'table', head: ['Option', 'What it does'], rows: [
        ['`--src <folders>`', 'Folders to lint, separated by commas. The default is `src`.'],
        ['`--project <file>`', 'The tsconfig to use. The default is `tsconfig.json`.'],
        ['`--url <url>`', 'A page of your running app to test for accessibility.'],
        ['`--stylesheet <import>`', 'A Hooklink stylesheet your app imports once at its root, so files that use its components aren’t reported. Repeat it for each one.'],
        ['`--skip <steps>`', 'Steps to leave out: `lint`, `types`, `accessibility`.'],
        ['`--strict`', 'Fail on warnings too.'],
        ['`--json`, `--markdown`', 'Print the report for a tool, or for a pull request comment.'],
      ] },
      { type: 'p', text: 'It exits with 0 for a pass, 1 for a fail and 2 for an option it doesn’t know.' },
      { type: 'h', text: 'What it can’t tell you' },
      { type: 'p', text: 'The accessibility step tests one page as it first loads. Open a dialog or menu yourself and try it with a keyboard. A pass doesn’t mean the feature does what was asked, so keep your own tests.' },
      { type: 'links', pages: ['lint-rules', 'github-action', 'reviewing'] },
    ],
  },
  'lint-rules': {
    title: 'Lint rules', category: 'Project tools', does: 'catch mistakes as you type',
    description: 'All 13 ESLint rules for Hooklink, with a wrong and a right example for each: decimals without a scale, rounded sums, missing styles and more.',
    lead: 'These ESLint rules catch mistakes that compile and look right, such as an exact total rounded by accident. You see them in your editor, and so does your coding agent.',
    blocks: [
      { type: 'h', text: 'Turn them on' },
      { type: 'p', text: 'If your project uses ESLint, `npx @koiwu/hooklink-init` does this for you. By hand, install the plugin and add it to your config. It needs ESLint 9 or 10.' },
      { type: 'command', code: 'npm install --save-dev @koiwu/eslint-plugin-hooklink' },
      { type: 'code', code: eslintConfig },
      { type: 'h', text: 'Two presets' },
      { type: 'list', items: [
        '**`recommended`**: for every project. Only code that gives wrong results or crashes is an error. The rest are warnings.',
        '**`strict`**: every rule is an error, for a team that wants CI to enforce them all.',
      ] },
      { type: 'h', text: 'Every rule' },
      { type: 'table', head: ['Rule', 'In recommended', 'What it catches'], rows: lintRules.map((rule) => ['`' + rule.name + '`', rule.level, rule.catches]) },
      ...lintRules.flatMap((rule) => [
        { type: 'h' as const, text: rule.name },
        { type: 'p' as const, text: rule.why },
        { type: 'code' as const, code: '// Wrong\n' + rule.wrong + '\n\n// Right\n' + rule.right },
      ]),
      { type: 'h', text: 'Stylesheets imported once' },
      { type: 'p', text: 'Most apps import each stylesheet once, at the root. List those in the settings, so `missing-stylesheet` doesn’t report every file that uses a component.' },
      { type: 'code', code: eslintStyles },
      { type: 'h', text: 'What the rules can’t see' },
      { type: 'p', text: 'Each rule reads one file at a time. It can’t follow a value that comes from another file, so no report doesn’t prove the code is right. `hooklink-check` adds a type check and an accessibility test.' },
      { type: 'links', pages: ['hooklink-check', 'hooklink-init'] },
    ],
  },
  'github-action': {
    title: 'Check pull requests', category: 'Project tools', does: 'a GitHub Action with a report',
    description: 'Add a GitHub Action that runs the Hooklink check on every pull request and keeps one comment with the lint, type and accessibility report.',
    lead: 'Run the Hooklink check on every pull request. One comment shows the report and is updated with each push.',
    blocks: [
      { type: 'h', text: 'Add the workflow' },
      { type: 'p', text: 'Save this file, commit it and open a pull request.' },
      { type: 'code', code: workflow },
      { type: 'h', text: 'Why there are two jobs' },
      { type: 'p', text: 'The first job runs the pull request’s code, so it gets no permission to write to your repository. The second job can write a comment, and it runs none of that code. Keep them separate.' },
      { type: 'h', text: 'Settings' },
      { type: 'table', head: ['Input', 'Default', 'What it does'], rows: [
        ['`working-directory`', '`.`', 'The project’s folder.'],
        ['`src`', '`src`', 'Folders to lint, separated by commas.'],
        ['`project`', '`tsconfig.json`', 'The tsconfig to use.'],
        ['`url`', 'none', 'A page to test for accessibility. Start your app in an earlier step.'],
        ['`stylesheets`', 'none', 'Hooklink stylesheets your app imports once at its root.'],
        ['`skip`', 'none', 'Steps to leave out.'],
        ['`strict`', '`false`', 'Fail on warnings too.'],
        ['`fail-on-error`', '`true`', 'Fail the job when the check fails.'],
      ] },
      { type: 'h', text: 'Pull requests from forks' },
      { type: 'p', text: 'GitHub gives these a read-only token, so there is no comment. The report is still in the job’s summary and log.' },
      { type: 'links', pages: ['hooklink-check', 'bundle-size', 'reviewing'] },
    ],
  },
  'bundle-size': {
    title: 'Measure what you import', category: 'Project tools', does: 'the size of each import',
    description: 'See what each Hooklink import adds to your app in gzipped bytes, compare it with its size budget, and fail CI when an import is over.',
    lead: 'See how many bytes each Hooklink import adds to your app. It reads your code, so you get only the imports you use.',
    blocks: [
      { type: 'h', text: 'Run it' },
      { type: 'command', code: 'npx -p @koiwu/hooklink-check hooklink-size' },
      { type: 'p', text: 'It needs `esbuild` in your project. This is the result for a small app:' },
      { type: 'code', code: `Import         From                              Gzipped   Metro  Metro alone  Budget
useForm        @koiwu/react-hooklink               5,731  16,802        5,804   5,900
useDataSource  @koiwu/react-hooklink-data/react    3,220   6,155
TextField      @koiwu/react-hooklink-ui/forms      1,605   9,912

All of them together: 9,824 bytes gzipped.` },
      { type: 'h', text: 'Read the columns' },
      { type: 'list', items: [
        '**Gzipped**: what the import adds with Vite, webpack, Next.js and other bundlers that drop unused code. React is left out.',
        '**Metro**: what it adds in React Native, where the whole module is kept.',
        '**Metro alone**: the same import from its own path, such as `@koiwu/react-hooklink/useForm`.',
        '**Budget**: the most the import may add. Every core export has one.',
      ] },
      { type: 'p', text: 'Imports share code, so the total is smaller than the rows added up.' },
      { type: 'h', text: 'Use it in CI' },
      { type: 'p', text: 'The command exits with 1 when an import is over its budget or can’t be measured. In GitHub Actions, the table is added to the job’s summary.' },
      { type: 'h', text: 'Options' },
      { type: 'table', head: ['Option', 'What it does'], rows: [
        ['`--src <folders>`', 'Folders to read, separated by commas. The default is `src`.'],
        ['`--only <names>`', 'Measure only these exports, such as `useForm,DataTable`.'],
        ['`--all`', 'Measure every export of the Hooklink packages you have.'],
        ['`--json`, `--markdown`', 'Print the result in another format.'],
      ] },
      { type: 'links', pages: ['benchmarks', 'github-action'] },
    ],
  },
  'claude-code-plugin': {
    title: 'Claude Code plugin', category: 'Project tools', does: 'the docs and two skills',
    description: 'Install the Hooklink plugin for Claude Code. It connects the hosted docs and adds a skill to use Hooklink and a skill to check the code.',
    lead: 'The plugin connects Claude Code to the Hooklink docs and adds two skills. Claude runs them by itself when they fit.',
    blocks: [
      { type: 'h', text: 'Install it' },
      { type: 'command', code: 'claude plugin marketplace add wuuster/koiwu\nclaude plugin install react-hooklink@hooklink' },
      { type: 'h', text: 'What you get' },
      { type: 'table', head: ['Part', 'What it does'], rows: [
        ['`/react-hooklink:use-hooklink`', 'Reads the docs inside your installed packages before Claude uses a Hooklink export.'],
        ['`/react-hooklink:check-hooklink`', 'Runs the lint rules and type check, then reviews the change against each export’s known mistakes.'],
        ['MCP server', 'Connects `https://hooklink.org/mcp`, so Claude can look up docs as it works.'],
      ] },
      { type: 'p', text: 'You can also type a skill’s name to run it yourself.' },
      { type: 'h', text: 'Plugin or setup command?' },
      { type: 'p', text: 'The plugin is for you, in every project you open with Claude Code. `npx @koiwu/hooklink-init` writes files into one project, so everyone who works on it gets the same setup, including people who use Cursor or Codex.' },
      { type: 'p', text: 'The plugin uses the hosted server, and `check_snippet` sends the code you check to hooklink.org. If your code must stay on your machine, use the setup command with `--mcp local`.' },
      { type: 'links', pages: ['hooklink-init', 'mcp-server', 'hosted-mcp'] },
    ],
  },
  reviewing: {
    title: 'Review code that uses Hooklink', category: 'Project tools', does: 'a short checklist',
    description: 'Review a pull request that uses Hooklink, written by a person or a coding agent: run the check, look up each export, then test it yourself.',
    lead: 'A short way to review a change that uses Hooklink, whether a person or a coding agent wrote it.',
    blocks: [
      { type: 'h', text: '1. Let the tools go first' },
      { type: 'command', code: 'npx @koiwu/hooklink-check' },
      { type: 'p', text: 'Fix anything that fails. For each warning, the code should change, or the pull request should say in a line why it is right.' },
      { type: 'h', text: '2. Look up each export' },
      { type: 'p', text: 'Each library package has a spec file with notes for reviewers. For each Hooklink export in the change, find it in `node_modules/@koiwu/<package>/docs/spec.json` and read these fields.' },
      { type: 'table', head: ['Field', 'What to check'], rows: [
        ['`review`', 'The points a reviewer should confirm.'],
        ['`traps`', 'Mistakes that compile and look right. No lint rule catches some of these.'],
        ['`sensitive`', 'Where private data goes, such as browser storage, the URL or an AI model.'],
        ['`stylesheet`', 'The stylesheet a component needs. It should be imported once, at the app’s root.'],
        ['`client`', 'Whether it can only run in a client component.'],
        ['`status`', 'Whether it is stable, experimental or on its way out.'],
      ] },
      { type: 'h', text: '3. Then review as usual' },
      { type: 'list', items: [
        'Does the change do what was asked, and do its tests prove it?',
        'Can you use it with only a keyboard?',
        'Open every dialog, menu and error message. The automatic accessibility test sees a page only as it first loads.',
      ] },
      { type: 'p', text: `The [full version](${BLOB}REVIEWING.md) is in the repository.` },
      { type: 'links', pages: ['hooklink-check', 'spec-file', 'lint-rules'] },
    ],
  },
  'spec-file': {
    title: 'The spec file', category: 'Project tools', does: 'every export, for tools to read',
    description: 'Each Hooklink library package ships docs/spec.json: the signature of every export, and examples, known traps and server behavior for those you call.',
    lead: 'Each of the four library packages includes a file that describes its exports in a form tools can read. Use it to build your own checks, or let a coding agent look things up in it.',
    blocks: [
      { type: 'h', text: 'Where it is' },
      { type: 'p', text: 'Look in `node_modules/@koiwu/<package>/docs/spec.json`. It describes the version you have installed. Core 1.6, UI 0.2.2, Data 0.2.2 and AI 0.1.1 are the first versions that have it.' },
      { type: 'h', text: 'Read it' },
      { type: 'p', text: 'This Node script prints a hook’s signature, its known traps and what a reviewer should check. Save it as `read-spec.mjs` in your project.' },
      { type: 'code', code: specScript },
      { type: 'h', text: 'What an export has' },
      { type: 'p', text: 'Every export has the first two rows and a `status`. Hooks, components, functions and classes you use directly also have an example, review notes and platform results. The other fields are there only where they apply. Types have fewer fields.' },
      { type: 'table', head: ['Field', 'What it holds'], rows: [
        ['`name`, `kind`, `import`', 'The export’s name, what it is and where to import it from.'],
        ['`signature`, `summary`', 'Its types, and what it does in a sentence or two.'],
        ['`example`', 'A complete module. Each one is type-checked and loaded on a server.'],
        ['`status`', '`stable`, `experimental` or `deprecated`.'],
        ['`traps`', 'Mistakes that compile and look right, with the lint rule that catches each one, if there is one.'],
        ['`review`', 'What a reviewer should check.'],
        ['`sensitive`', 'What private data it handles and where the data goes.'],
        ['`serverRendering`, `client`', 'What it does on a server, and whether it needs a client component.'],
        ['`platforms.reactNative`', '`works`, `needs-changes` or `web-only`, with a note.'],
        ['`size`', 'Its size budget: the most gzipped bytes it may add. Only core has budgets.'],
      ] },
      { type: 'h', text: 'Can I rely on the format?' },
      { type: 'p', text: 'Yes, for all of 1.x. Fields keep their meaning and none goes away. New ones may be added, so ignore any you don’t know.' },
      { type: 'p', text: `The repository has [every field](${BLOB}spec/README.md) and a [JSON Schema](${BLOB}spec/schema.json).` },
      { type: 'links', pages: ['reviewing', 'stability', 'mcp-server'] },
    ],
  },
  stability: {
    title: 'Stability promise', category: 'Releases', does: 'what won’t break in 1.x',
    description: 'What Hooklink promises not to break in 1.x, how a feature is retired, how long old versions get fixes, and what isn’t covered.',
    lead: 'Code that uses Hooklink keeps working when you install a new 1.x version. This page says what that covers.',
    blocks: [
      { type: 'h', text: 'What won’t break in 1.x' },
      { type: 'list', items: [
        '**Stable exports** keep their names, import paths and types. New options may be added.',
        '**Documented behavior** stays as the docs describe it, including on a server.',
        '**Commands, MCP tools and lint rule names** stay the same.',
        '**`hooklink-check`**: code that passes keeps passing after a minor update. A new rule starts as a warning.',
        '**No dependencies** in core, besides React.',
        '**React 18 and 19** are supported in every 1.x release.',
      ] },
      { type: 'h', text: 'What isn’t covered' },
      { type: 'list', items: [
        'Exports marked experimental, such as `inspector`. These can change in a minor release.',
        'Files that aren’t public import paths, such as those in `dist/`.',
        'The exact HTML, class names and text of components, unless their page says otherwise.',
        'A fix that makes something do what its docs already said.',
        'The `strict` lint preset and `--strict`, which may report more in any release.',
      ] },
      { type: 'h', text: 'How something is retired' },
      { type: 'list', items: [
        'It is marked deprecated first, with what to use instead. A lint rule warns where you use it.',
        'It keeps working for at least 6 months, and until the next major version.',
        'It is removed only in a major version, and the changelog says what replaces it.',
      ] },
      { type: 'p', text: 'There is one exception. Something that can’t be kept safe may be removed sooner, and the changelog will say why.' },
      { type: 'h', text: 'After 2.0' },
      { type: 'p', text: 'The last 1.x version will get security and data-loss fixes for 12 months.' },
      { type: 'h', text: 'The packages before 1.0' },
      { type: 'p', text: `UI ${packageVersions.ui}, Data ${packageVersions.data} and AI ${packageVersions.ai} are still 0.x. For them, a change in the middle number, such as 0.2 to 0.3, may break things. A change in the last number won’t.` },
      { type: 'p', text: `The [full promise](${BLOB}STABILITY.md) is in the repository.` },
      { type: 'links', pages: ['versions', 'changelog'] },
    ],
  },
  nextjs: {
    title: 'Next.js and server rendering', category: 'Guides', does: 'client components and safe defaults',
    description: 'Use Hooklink with the Next.js App Router: where to add use client, which components work on the server, and what each hook returns there.',
    lead: 'Hooklink works with the Next.js App Router. Put hooks in client components, and use the form components anywhere.',
    blocks: [
      { type: 'h', text: 'Use a hook' },
      { type: 'p', text: 'Every hook needs a client component. Add `\'use client\'` as the first line of the file. Save this as `app/city-search.tsx`.' },
      { type: 'code', code: citySearch },
      { type: 'p', text: 'Without that line, the build stops with an error such as `useState is not a function`. The `no-browser-only-in-ssr` lint rule reports it earlier, in your editor.' },
      { type: 'h', text: 'Use it on a page' },
      { type: 'p', text: 'The page can stay a Server Component. The UI components are already marked as client components, so you can use them there directly.' },
      { type: 'code', code: nextPage },
      { type: 'p', text: 'Import the stylesheet once, in `app/layout.tsx`.' },
      { type: 'code', code: nextLayout },
      { type: 'h', text: 'Open a file' },
      { type: 'p', text: 'The data engine runs in a Web Worker. Next.js finds and bundles it, with nothing to configure. The file opens in the browser and isn’t uploaded.' },
      { type: 'code', code: nextTotal },
      { type: 'p', text: 'Don’t call `createDataSource` while rendering, because a server has no Web Worker. `useDataSource` waits for the browser by itself.' },
      { type: 'h', text: 'Values that only the browser knows' },
      { type: 'p', text: 'A server can’t know the window’s width or what is saved in the browser. There, each hook returns a safe stand-in, and the real value follows once the page loads. For `useMediaQuery`, you choose the stand-in with the second argument.' },
      { type: 'code', code: `const wide = useMediaQuery('(min-width: 800px)', true);` },
      { type: 'h', text: 'What each core export does on the server' },
      { type: 'table', head: ['Export', 'On the server'], rows: server as [string, string][] },
      { type: 'h', text: 'What was tested' },
      { type: 'p', text: 'Production builds of a small App Router app with Next.js 16.5.3, using Turbopack and webpack, opened in Chromium. It used core hooks, a form field, the data table and an exact total from a CSV file. Other versions and the Pages Router weren’t tested.' },
      { type: 'links', pages: ['lint-rules', 'getting-started', 'data-engine'] },
    ],
  },
  'react-native': {
    title: 'React Native', category: 'Guides', does: 'what works, export by export',
    description: 'Hooklink doesn’t officially support React Native yet. See which core hooks work there today, which need changes and which are web only.',
    lead: 'Hooklink is made for the web and doesn’t officially support React Native yet. Many of the core hooks work there anyway. This page lists them.',
    blocks: [
      { type: 'h', text: 'The short answer' },
      { type: 'table', head: ['Package', 'In React Native'], rows: [
        ['Core', `${native.core.works.length} exports work as they are, ${native.core.changes.length} need changes and ${native.core.web.length} are web only.`],
        ['UI', 'The components are web only. They render HTML.'],
        ['Data', 'The hooks don’t work today. The Hermes engine can’t compile a line that starts the Web Worker.'],
        ['AI', 'The chat components are web only. The helpers for questions about your data don’t depend on the browser.'],
      ] },
      { type: 'h', text: 'Core exports that work' },
      { type: 'p', text: names(native.core.works) + '.' },
      { type: 'h', text: 'Core exports that need changes' },
      { type: 'table', head: ['Export', 'What to know'], rows: native.core.changes as [string, string][] },
      { type: 'h', text: 'Core exports that are web only' },
      { type: 'p', text: names(native.core.web) + '.' },
      { type: 'h', text: 'Use a form' },
      { type: 'p', text: 'A React Native `TextInput` sends text to `onChangeText`, so pass the field’s `onChange` there instead of spreading the whole field.' },
      { type: 'code', code: nativeForm },
      { type: 'h', text: 'Import from the hook’s own path' },
      { type: 'p', text: 'React Native’s bundler keeps the whole module you import from. Importing from `@koiwu/react-hooklink/useForm` loads that hook alone instead of all of core.' },
      { type: 'h', text: 'Let the lint rules warn you' },
      { type: 'p', text: '`no-web-only-in-native` and `native-needs-changes` read these same results and report an export that won’t work in React Native code.' },
      { type: 'h', text: 'How this was checked' },
      { type: 'p', text: 'Core, the data hooks and the UI helpers were run in React Native’s test setup in December 2026. Each entry of those packages was also bundled with Metro and compiled for Hermes. The results for components and the AI package come from reading the source. Nothing was run on a device or simulator, so test on one before you rely on it.' },
      { type: 'p', text: 'The details are in [issue 22](https://github.com/wuuster/koiwu/issues/22).' },
      { type: 'links', pages: ['lint-rules', 'bundle-size', 'spec-file'] },
    ],
  },
};
