---
name: check-hooklink
description: Use after writing or changing code that imports Hooklink, or when asked to check or review it. Runs Hooklink's lint rules and the project's type check, and reviews the diff against the review notes in each package's spec.
---

1. If the project lints with Hooklink's ESLint rules (`@koiwu/eslint-plugin-hooklink`), lint the files you changed the way the project already does and fix every Hooklink error. Treat a warning as a question: fix it, or say in one line why the code is right as it is.
2. Type check the project the way it already does and fix what that finds in the files you changed.
3. For each Hooklink export the change uses, read its entry in `docs/spec.json` in the project's own copy of the package. Check the diff against its `traps` and `review` lines, and against `stylesheet` (the stylesheet is imported once, at the app's root), `client` (it isn't used in a React Server Component) and `sensitive` (where its data goes is what the user expects).
4. Report what you fixed and anything left for the user to decide. If the project has no lint or type check, say so and don't add one. Don't change code outside what you were asked to change to make a check pass.
