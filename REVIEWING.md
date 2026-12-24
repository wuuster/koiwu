# Reviewing a change that uses Hooklink

How to review a pull request that uses Hooklink, whoever wrote it: a person, or an agent. Most of it a tool does; the
rest is a short list for each export the change uses.

New in Hooklink 1.6.

## 1. Let the tools go first

- **`hooklink check`** runs the Hooklink lint rules, the project's type check and an accessibility test of a running
  page, and says pass or fail. The [GitHub Action](hooklink-check/README.md#on-pull-requests-github-action) runs it on
  the pull request and keeps one comment with the report. A fail is the first thing to fix.
- **Warnings** don't fail the check by default. Each one is a question: the code should change, or the pull request
  should say in a line why it is right as it is. `--strict` fails on them too.
- **`hooklink-size`** shows what each Hooklink import adds to the app, and its budget. A large new import is worth a
  question, for React Native above all, where an import from a package's main entry loads all of it.

The lint rules catch these in the code itself, whatever the review below finds:

| Rule | In `recommended` | What it catches |
| --- | --- | --- |
| `decimal-without-scale` | error | A decimal column with no scale |
| `sum-as-number` | error | An exact sum or mean turned into a JavaScript number |
| `no-browser-only-in-ssr` | error | A hook, or another client-only export, in a React Server Component |
| `no-web-only-in-native` | error | An export that can't work in React Native, in React Native code |
| `state-switch-options` | error | A `StateSwitch` with fewer than 2 or more than 7 options, which throws when it renders |
| `inspector-in-production` | warning | The inspector turned on outside development |
| `missing-stylesheet` | warning | A component whose stylesheet isn't imported |
| `prefer-use-debounce`, `prefer-built-in-hook` | warning | A timer, listener or storage effect written by hand that a hook does |
| `stream-live-region` | warning | Streamed text that Hooklink speaks, shown inside a live region too, so it is read twice |
| `no-deep-import`, `no-deprecated`, `native-needs-changes` | warning | An import path that isn't public, a deprecated export, an export that needs changes in React Native |

## 2. Read the spec for each export the change uses

Each package ships `docs/spec.json`, with an entry for every export. For each Hooklink export in the diff, look it up
(`node_modules/@koiwu/<package>/docs/spec.json`, or the package's folder in this repository) and check the diff
against these fields:

- **`review`**: what a reviewer should check in a diff that uses it. For example, for `useForm`: every input spreads
  `form.field(path)`, and every message element spreads `form.errorProps(path)`.
- **`traps`**: mistakes that compile and look right. The lint rules catch some; the rest are for the reviewer.
- **`sensitive`**: what sensitive data it handles and where that data goes, such as `browser-storage`, `url`,
  `sent-to-model` or `writes-out`. Check that the data the change puts there is fine to put there.
- **`stylesheet`**: the stylesheet a component needs, imported once at the app's root.
- **`client`** and **`serverRendering`**: whether it can run in a React Server Component, and what it does on the
  server, where there is no window.
- **`status`**: an `experimental` export may change in a minor release; a `deprecated` one names what to use instead.

Every export of core, the data package's hooks, and the components and hooks of the ui and ai packages that have something to check have `review` lines. Every ui and ai component with a stylesheet also carries the `missing-stylesheet` trap.

## 3. Then the usual

Hooklink doesn't replace the rest of a review: whether the change does what was asked, whether its tests test it,
and whether the person using it can do so with a keyboard and a screen reader. The accessibility test in
`hooklink check` covers one page in one state; a dialog, a menu or an error message needs its state opened to be
tested.

## For agents

The same steps, for an agent checking its own work, are in the Claude Code plugin's `check-hooklink` skill
(`hooklink-claude-plugin/skills/check-hooklink/SKILL.md`).
