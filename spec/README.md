# The Hooklink spec

One machine-readable description of every export in the Hooklink packages, so that a coding tool, an agent or a
reviewer can learn what each export is for, how to call it and what goes wrong with it, without reading the docs
site or the source. It is new in 1.6.

Each package ships its own spec at `docs/spec.json`, next to the docs pages it points to:

| Package | Spec file in `node_modules` |
| --- | --- |
| `@koiwu/react-hooklink` | `@koiwu/react-hooklink/docs/spec.json` |
| `@koiwu/react-hooklink-ui` | `@koiwu/react-hooklink-ui/docs/spec.json` |
| `@koiwu/react-hooklink-data` | `@koiwu/react-hooklink-data/docs/spec.json` |
| `@koiwu/react-hooklink-ai` | `@koiwu/react-hooklink-ai/docs/spec.json` |

The spec describes the version of the package it ships in, so an agent reading it from `node_modules` reads the
spec of the code it is working with.

## What a spec file holds

[`schema.json`](schema.json) is the JSON Schema for a spec file. In short:

```json
{
  "specVersion": 1,
  "package": "@koiwu/react-hooklink",
  "version": "1.6.0",
  "exports": [
    {
      "name": "useDebounce",
      "kind": "hook",
      "import": "@koiwu/react-hooklink",
      "status": "stable",
      "signature": "function useDebounce<T>(value: T, delay: number): T",
      "summary": "Returns `value` once it has stopped changing for `delay` milliseconds.",
      "example": "import { useState } from 'react';\nimport { useDebounce } from '@koiwu/react-hooklink';\n…",
      "docs": "docs/hooks/useDebounce.md",
      "traps": [{ "id": "unstable-value", "text": "A new object or array on every render never settles. Pass a primitive or a memoized value.", "level": "advisory" }],
      "sensitive": [],
      "review": ["The value passed in is a primitive, state, or comes from useMemo."]
    }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `specVersion` | The format of this file. It goes up only when a field changes meaning or goes away; new optional fields don't change it. |
| `package`, `version` | The package and version the spec describes. |
| `entries` | Every public import path of the package, code and stylesheets, including the paths that load one export. Anything else is a deep import. |
| `removed` | Exports taken out before a major release because they had to be, such as for a security fix, each with `name`, `import`, `version` and `reason`. Written as `$removed` in the package's notes. Missing when there are none. |
| `exports[].name` | The export's name, as imported. |
| `exports[].kind` | `hook`, `component`, `function`, `class`, `constant` or `type`. |
| `exports[].import` | The import path that has it, such as `@koiwu/react-hooklink-ui/forms`. |
| `exports[].entry` | A path that loads this export alone, such as `@koiwu/react-hooklink/useDebounce`. Bundlers that drop unused code don't need it; React Native's Metro does, since it loads the whole module an import names. Core only, for now. |
| `exports[].status` | `stable`, `experimental` or `deprecated`. The [stability promise](../STABILITY.md) covers `stable` exports, and deprecated ones until a major release removes them. |
| `exports[].signature` | Its declaration as the package's type declarations give it. |
| `exports[].summary` | The first paragraph of its doc comment. A type that only serves one export, such as its props, is summarised from its name. |
| `exports[].example` | A complete module that uses it: from `spec/examples/`, or the `@example` of its doc comment. Each one type-checks on its own, passes the lint rules and loads on a server. |
| `exports[].docs` | The docs page for it, as a path inside the package. |
| `exports[].stylesheet` | The stylesheet a component needs, such as `@koiwu/react-hooklink-ui/forms.css`. |
| `exports[].serverRendering` | What it returns or does on the server, where there is no window. On every export that exists at runtime. |
| `exports[].client` | `true` when it can only run in a client component, never in a React Server Component: every hook, and `createDataSource`. |
| `exports[].platforms.reactNative` | `works`, `needs-changes` or `web-only` in React Native, with a note, on every export that exists at runtime. From the React Native check (issue 22); the AI package's from reading its source, as its notes say. This is not a promise of React Native support. |
| `exports[].sensitive` | What sensitive data it handles, and where the data goes: `credential`, `money`, `browser-storage`, `cookie`, `url`, `clipboard`, `copies-values`, `sent-to-model`, `passes-through` (hands the app's values on to the app's own code) or `writes-out` (writes data to a file), each with a note. Only what the code shows is marked. An empty list: looked at, and nothing found. |
| `exports[].replaces` | Ids of hand-written patterns this export does, such as `interval-effect` for `useInterval`. |
| `exports[].traps` | Mistakes that compile and look right, each with a stable `id` that the lint plugin and `hooklink check` reuse. `level` says how much it matters: `required` (the lint plugin reports it as an error), `recommended` (as a warning) or `advisory` (no rule checks it), and `rule` names the rule. An empty list: looked at, and none found. |
| `exports[].review` | What a reviewer should check in a diff that uses it. |
| `exports[].size` | Core only: `budget`, the most gzipped bytes the export may add to an app that bundles it alone (unused code dropped, React left out), and `reason` where it has more than core's usual 1,024. Core's CI fails when an export is over its budget, and `hooklink-size` shows the budgets beside an app's imports. They are written in `spec/notes/react-hooklink.json`. |
| `exports[].deprecated` | For a deprecated export: what to use instead, and the release it goes away in. |

Fields that don't apply to an export are left out rather than set to `null`. Every export that exists at runtime has
a summary, example, review note, server rendering line, React Native result, and a `traps` and `sensitive` list, and
CI fails when one is missing. A type has a summary, and some have an example, which is checked the same way; the rest don't apply to it. Where something hasn't been checked,
such as React Native support as a whole, the notes say so; nothing is marked safe by being left out.

## Where it comes from

`scripts/spec.mjs` generates the spec from each package's type declarations in `dist/`, which is what an app gets
from npm, so it can't drift from the code: names, kinds, import paths, signatures, summaries, docs links and
stylesheets come from there, and core's examples from its doc comments. The other packages' examples are in
[`examples/`](examples), a file per export. The traps, review notes, server rendering lines, `sensitive` marks and
`replaces` ids are written by hand in [`notes/`](notes), one file per package, keyed by export name, with the exports
that have no traps or nothing sensitive listed in `$noTraps` and `$notSensitive`: a new export fails the check until
it is in one place or the other. The React Native results are in `notes/react-native.json`, keyed by import path. A
note or example for an export that doesn't exist fails the check.

Each package's build regenerates its own spec right after it writes the type declarations, so building a
package before you commit keeps its spec up to date:

```sh
# build core and data first, then ui and ai, as CI does; each one rewrites its docs/spec.json
npm run build --workspace react-hooklink
npm run build --workspace react-hooklink-data
npm run build --workspace react-hooklink-ui
npm run build --workspace react-hooklink-ai

node scripts/spec.mjs --only react-hooklink    # one package's spec, from its dist/
node scripts/spec.mjs                          # every package's spec
node scripts/spec.mjs --check                  # fail if one is out of date, incomplete or doesn't match schema.json
node scripts/check-examples.mjs                # type-check, lint and load every example (build the packages first)
node --test scripts/spec.test.mjs
```

CI runs the check and the tests on every pull request that touches a package, so a spec that wasn't rebuilt is
caught there.

## Versioning

The spec is published with each release of each package. Within a major version it stays `specVersion` 1: new
optional fields may be added, and no field changes meaning or goes away, so read it in a way that ignores fields it
doesn't know. A new `specVersion` comes only with a major release, and is listed in the changelog of every package.
What else the packages promise, and how CI checks it against the spec, is in [STABILITY.md](../STABILITY.md).
Releases before 1.6 had no spec, so [`baseline/`](baseline) holds the API of Hooklink 1.5, written from its built
packages with `node scripts/spec.mjs --baseline <checkout>`; `scripts/spec-diff.mjs` compares with it where the base
branch has no spec.
[REVIEWING.md](../REVIEWING.md) shows how a reviewer uses the spec's `review`, `traps` and `sensitive` fields.
