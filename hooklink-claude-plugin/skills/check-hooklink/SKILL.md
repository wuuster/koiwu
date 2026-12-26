---
name: check-hooklink
description: Use after writing or changing code that imports Hooklink, or when asked to check or review it. Runs Hooklink's lint rules and the project's type check, and reviews the diff against the review notes in each package's spec.
---

1. If the project's ESLint config has the Hooklink plugin (`@koiwu/eslint-plugin-hooklink`), run ESLint on the files you changed and fix every Hooklink error. Treat a warning as a question: fix it, or say in one line why the code is right as it is.
2. Run the project's type check (for example `npx tsc --noEmit`) and fix what it finds in the files you changed.
3. For each Hooklink export the change uses, read its entry in `node_modules/@koiwu/<package>/docs/spec.json`. Check the diff against its `traps` and `review` lines, and against `stylesheet` (the stylesheet is imported once, at the app's root), `client` (it isn't used in a React Server Component) and `sensitive` (where its data goes is what the user expects).
4. Report what you fixed and anything left for the user to decide. Don't change code outside what you were asked to change to make a check pass.
