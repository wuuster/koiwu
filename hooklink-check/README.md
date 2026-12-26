# @koiwu/hooklink-check

One command that checks code built with Hooklink and says pass or fail. It runs three steps:

| Step | What it runs | Fails on |
| --- | --- | --- |
| `lint` | The Hooklink lint rules from `@koiwu/eslint-plugin-hooklink`, with its `recommended` preset, on the project's source | Any error from those rules, or a file that can't be read |
| `types` | The project's own TypeScript, with its `tsconfig.json` and the ones it references, writing nothing | Any type error |
| `accessibility` | axe-core in a real browser on a page of the running app (WCAG 2.0, 2.1 and 2.2, A and AA rules) | Any serious or critical violation, or an uncaught error on the page |

Warnings are listed and don't fail the check. With `--strict`, they do: the lint step uses the plugin's `strict`
preset, where every rule is an error, and every accessibility finding counts.

A step that can't run, because what it needs isn't installed, is reported as not run, and that fails the check
too: a pass means every step was checked. A step with nothing to check, such as no `tsconfig.json` or no `--url`,
is skipped and doesn't fail it.

The same goes for what would otherwise slip through:

- A tsconfig that names no files, such as one whose `include` has a typo, is reported as not run. A solution
  config, with no `include` or `files` entries of its own, only needs its `references`. `noCheck` is turned off for
  the check.
- A linted TypeScript file that no checked tsconfig takes in, such as one in another package of a workspace, is
  named in the summary. It doesn't fail the check: point `--project` at its tsconfig to check it.
- A page that answers with an error, shows nothing a person can see, or shows the dev server's error overlay is
  reported as not run.
- `node_modules`, `.next` and folders starting with a dot aren't linted, nor are the `dist`, `build`, `coverage`
  and `out` folders beside a `package.json`. A folder such as `src/build` is.

What the code turns off itself, with `eslint-disable` comments or `// @ts-nocheck`, stays off. The summary counts it.

It uses the ESLint, typescript-eslint, TypeScript, Playwright and axe-core that the project already has, so the
check runs with the versions the project builds with and adds none of them. Global installs don't count.

New in Hooklink 1.6. `hooklink check` and `hooklink size` from `@koiwu/react-hooklink-ai` 0.1.1 or later run it too.

## Use

```sh
npx @koiwu/hooklink-check                      # the project in this folder, linting src/
npx @koiwu/hooklink-check app --src src,lib    # another folder, and other source folders
npx @koiwu/hooklink-check --url http://localhost:5173 --stylesheet @koiwu/react-hooklink-ui/forms.css
npx @koiwu/hooklink-check --json               # the report as JSON, for CI or an agent
npx @koiwu/hooklink-check --markdown           # the report as Markdown, for a pull request comment
```

| Option | Meaning |
| --- | --- |
| `--src <folders>` | Folders to lint, comma-separated. Default `src`. |
| `--project <file>` | The tsconfig to type check with. Default `tsconfig.json`. |
| `--url <url>` | A page of the running app to test for accessibility. |
| `--stylesheet <import>` | A Hooklink stylesheet the app imports once at its root, so files that only use the components aren't reported. Repeat it for each one. |
| `--skip <steps>` | Steps to leave out: `lint`, `types`, `accessibility`. |
| `--strict` | Fail on warnings too. |
| `--json` | Print the report as JSON. |
| `--markdown` | Print the report as Markdown. |

It exits 0 when the check passes, 1 when it fails and 2 for an option it doesn't know.

```text
hooklink check: failed

FAIL    lint: 1 file checked: 1 error, 0 warnings.
        src/totals.ts:2:37 error hooklink/decimal-without-scale: "amount: 'decimal'" gives the column no scale, …
FAIL    types: 1 type error.
        src/totals.ts:4:14 error TS2322: Type 'string' is not assignable to type 'number'.
SKIP    accessibility: No page to test. Pass --url with a page of the running app, such as http://localhost:5173.
```

From code:

```js
import { check, formatReport } from '@koiwu/hooklink-check';

const report = await check('.', { dirs: ['src'], url: 'http://localhost:5173' });
console.log(formatReport(report));
process.exitCode = report.passed ? 0 : 1;
```

## On pull requests (GitHub Action)

The action in this folder runs the check on a pull request and writes the report to the job summary. A second action,
in `comment/`, keeps one comment on the pull request up to date with it.

They run in two jobs on purpose. The check runs the project's own ESLint, TypeScript and packages, so it runs the
pull request's code. That job gets no permission to write. The job that comments can write, and runs none of the
project's code.

```yaml
# .github/workflows/hooklink.yml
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
        uses: wuuster/koiwu/hooklink-check@react-hooklink-v1.6.0
        with:
          src: src
          stylesheets: '@koiwu/react-hooklink-ui/forms.css'
      - if: always() && steps.hooklink.outputs.report
        uses: actions/upload-artifact@v7
        with:
          name: hooklink-check
          path: ${{ steps.hooklink.outputs.report }}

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
      - uses: wuuster/koiwu/hooklink-check/comment@react-hooklink-v1.6.0
```

The tag exists once 1.6 is released. Until then, pin a commit.

| Input | Default | Meaning |
| --- | --- | --- |
| `working-directory` | `.` | The project's folder |
| `src` | `src` | Folders to lint, comma-separated |
| `project` | `tsconfig.json` | The tsconfig to type check with |
| `url` | none | A page of the running app to test for accessibility; start the app in an earlier step |
| `stylesheets` | none | Hooklink stylesheets the app imports once at its root |
| `skip` | none | Steps to leave out |
| `strict` | `false` | Fail on warnings too |
| `fail-on-error` | `true` | Fail the job when the check fails |

The outputs are `passed` (`true` or `false`) and `report`, the path of the Markdown report.

The comment action takes `report` (default `hooklink-check.md`), `github-token` and `comment-author` (default
`github-actions[bot]`; only that account's earlier comment is updated). A pull request from a fork gets a read-only
token, so it can't be commented on; the report is still in the check job's summary and log.

## Size of each import (hooklink size)

`hooklink-size` shows what each Hooklink import costs the app. It reads the imports in the project's source,
bundles each one the way an app bundler would, with React left out, and prints two sizes in gzipped bytes:

- **Gzipped:** with unused code dropped, as Vite, webpack, Rollup, esbuild and Next.js build it.
- **Metro:** as React Native's Metro builds it. Metro keeps the whole module an import names, so an import from
  `@koiwu/react-hooklink` loads all of it. **Metro alone** is the same import from the path that loads only that
  export, such as `@koiwu/react-hooklink/useDebounce`.

```sh
npx -p @koiwu/hooklink-check hooklink-size                        # the imports in src/
npx -p @koiwu/hooklink-check hooklink-size --src src,app          # other source folders
npx -p @koiwu/hooklink-check hooklink-size --all                  # every export of the installed Hooklink packages
npx -p @koiwu/hooklink-check hooklink-size --only useForm,DataTable
npx -p @koiwu/hooklink-check hooklink-size --json                 # or --markdown
```

```text
Import           From                            Gzipped   Metro  Metro alone
DataTable        @koiwu/react-hooklink-ui/table   12,220  12,640
useForm          @koiwu/react-hooklink             5,925  16,825        6,003
useDebounce      @koiwu/react-hooklink               126  16,825          209
```

Where a package's spec sets a size budget for an export (core does, for every export), the table shows it, and the
command exits 1 when an import is over it. In GitHub Actions the table is also added to the job summary. Like the check, it uses the project's own
esbuild and TypeScript (TypeScript only to read the imports; without it a plain reading is used).

## Tests

```sh
cd hooklink-check && npm test
```

Build the packages first (`npm run build --workspace react-hooklink` and the others), since the size tests measure
them. The accessibility test in a real browser runs only where Chromium is installed for Playwright.
