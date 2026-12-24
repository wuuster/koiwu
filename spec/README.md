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
      "traps": [{ "id": "unstable-value", "text": "A new object or array on every render never settles. Pass a primitive or a memoized value." }],
      "review": ["The value passed in is a primitive, state, or comes from useMemo."]
    }
  ]
}
```

| Field | Meaning |
| --- | --- |
| `specVersion` | The format of this file. It goes up only when a field changes meaning or goes away; new optional fields don't change it. |
| `package`, `version` | The package and version the spec describes. |
| `exports[].name` | The export's name, as imported. |
| `exports[].kind` | `hook`, `component`, `function`, `class`, `constant` or `type`. |
| `exports[].import` | The import path that has it, such as `@koiwu/react-hooklink-ui/forms`. |
| `exports[].status` | `stable`, `experimental` or `deprecated`. The stability promise covers `stable` exports only. |
| `exports[].signature` | Its declaration as the package's type declarations give it. |
| `exports[].summary` | The first paragraph of its doc comment. |
| `exports[].example` | Its `@example` code, which type checks against the package in the repository's tests. |
| `exports[].docs` | The docs page for it, as a path inside the package. |
| `exports[].stylesheet` | The stylesheet a component needs, such as `@koiwu/react-hooklink-ui/forms.css`. |
| `exports[].serverRendering` | What it returns or does on the server, where there is no window. |
| `exports[].traps` | Mistakes that compile and look right, each with a stable `id` that the lint plugin and `hooklink check` reuse. |
| `exports[].review` | What a reviewer should check in a diff that uses it. |
| `exports[].deprecated` | For a deprecated export: what to use instead, and the release it goes away in. |

Fields that don't apply to an export are left out rather than set to `null`.

## Where it comes from

The spec is generated from the source and the type declarations, so it can't drift from the code: the names,
kinds, signatures, summaries, examples and docs links come from there. The traps and review notes are written by
hand, once per export, and kept with the generator. The repository's checks fail when a committed spec is out of
date.

## Versioning

The spec is published with each release of each package. A `specVersion` change is listed in the changelog of
every package, and the old format stays readable for at least one minor release.
