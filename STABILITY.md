# Hooklink stability promise

Code that uses Hooklink, written by people or by agents, keeps working across releases. A company can require
`hooklink check` in CI and build on the spec without a release breaking either. This page says what is promised, what
isn't, and how a change that would break code is made instead.

New in Hooklink 1.6. It covers `@koiwu/react-hooklink` from 1.6.0, and `@koiwu/react-hooklink-ui`,
`@koiwu/react-hooklink-data` and `@koiwu/react-hooklink-ai` from their next releases.

## What doesn't break in a minor or patch release

Versions follow [semantic versioning](https://semver.org). Within one major version (1.x), a minor or patch release
doesn't break these, except where [an export has to go sooner](#when-an-export-has-to-go-sooner):

- **Stable exports.** Every export that `docs/spec.json` lists with `"status": "stable"`: it stays, under the same
  name and import path, and code that type checks and works against its documented signature keeps doing both. New
  optional parameters, options, fields on what it returns, and new exports may be added.
- **Import paths.** Every path in the spec's `entries`, including the paths that load one export, such as
  `@koiwu/react-hooklink/useDebounce`, and the stylesheets.
- **Documented behaviour.** What an export's docs page and doc comment say it does, including what it does during
  server rendering (`serverRendering` in the spec).
- **The spec format.** `specVersion` 1: fields keep their meaning and none goes away. New optional fields may be
  added, so read the spec in a way that ignores fields it doesn't know.
- **The command lines.** The documented commands (`hooklink`, `hooklink-mcp`, `hooklink-check`, `hooklink-init`,
  `hooklink-size`), their options and their exit codes.
- **The lint rules and the check.** Rule ids stay, and the `recommended` preset doesn't gain an error in a minor: a
  new rule joins it as a warning, and becomes an error only in a major. So code that passes `hooklink check` keeps
  passing it after a minor update. The `strict` preset and `--strict` are the opt-in to be told everything, and may
  report more in any release.
- **The MCP tools.** The names and inputs of `find_hook`, `get_page`, `get_signature`, `search_docs` and `check_snippet`, on the local
  and the hosted server.
- **Zero dependencies and size.** Core keeps no dependencies for all of 1.x. A size budget in the spec can go down in
  any release; it goes up only with the reason written in the spec.
- **React.** Every release in 1.x supports React 18 and 19. Support for a new React major is added in a minor;
  support for an old one is dropped only in a major.

## What isn't covered

- Exports marked `experimental` in the spec. They may change or go in a minor release, and the changelog says so.
- Anything marked `@internal`, such as `form.store`, and anything that isn't in the spec: files inside `dist/`, chunk
  names, deep imports, and the code inside the packages.
- The exact markup, class names and text of components, except where a docs page says they are part of the API.
- The wording of error messages and warnings.
- A fix that makes an export do what its docs already said, when it didn't. If code may rely on the old behaviour,
  the changelog says so in its own line.
- A security fix, when a safe fix can't keep the old behaviour. The changelog and the security advisory say what
  changed and why. If the fix removes an export, it follows [When an export has to go sooner](#when-an-export-has-to-go-sooner).

## How a breaking change is made

1. **Deprecate first.** The export gets `@deprecated` in its doc comment, naming what to use instead. The spec marks it
   `"status": "deprecated"` with `deprecated.use` and `deprecated.removedIn`, the `no-deprecated` lint rule warns where
   it is used, and it warns once in development (never in production). It keeps working as before.
2. **Keep it for a while.** A deprecated export stays at least until the next major release, and at least 6 months
   after the release that deprecated it, whichever is later. That is the usual window; it can be longer when people
   need more time to move.
3. **Remove it in a major.** The major's changelog lists every removal with what replaces it, and a codemod does the
   change where it is mechanical.

## Long-term support

When 2.0 is released, the last 1.x minor gets security fixes, and fixes for bugs that lose or corrupt data, for 12
months. Each of those is a patch release. That is the usual period; it can be longer when necessary.

## When an export has to go sooner

An export can be removed before a major release, or before its 6 months are up, when that is necessary, such as when
it can't be kept safe. The changelog says why, in its own line, and so does the spec: the export is listed in
`removed` with the release and the reason (written as `$removed` in `spec/notes/<package>.json`). The CI check below
accepts a removal only when it is listed there.

## Packages before 1.0

`@koiwu/react-hooklink-ui`, `@koiwu/react-hooklink-data` and `@koiwu/react-hooklink-ai` are still 0.x. For them, a
minor release (0.2 to 0.3) counts as a major: it may break things, and deprecates first where it can. A patch release
(0.2.1 to 0.2.2) doesn't break anything. Each package gets the full promise from its 1.0.

## How it is checked

- Each package's `docs/spec.json` is rebuilt from its type declarations on every build, and CI fails when the
  committed spec is out of date.
- On every pull request, `scripts/spec-diff.mjs` compares the specs with the base branch (with the released 1.5 API,
  in `spec/baseline/`, where the base branch has no spec). It fails when a stable or
  deprecated export, or an import path, is gone, or a stable export became experimental, unless the version is a
  major (in 0.x, a minor) or the spec lists the export as removed early, with its reason. It lists every changed signature for the reviewer to judge, since a changed signature can be
  compatible, such as a new optional option.
- `scripts/check-core-deps.mjs` fails when core gains a dependency, and `react-hooklink/scripts/size.mjs` fails when an
  export is over its budget.
- CI runs the packages' tests against React 18 and 19.

The rest of this promise, such as behaviour, deprecation windows and support, is kept by review.
