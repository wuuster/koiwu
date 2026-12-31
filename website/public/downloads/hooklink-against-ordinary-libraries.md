# Hooklink 1.7 compared with other React libraries

Claude Code (Claude Sonnet 5.6), 30 December 2026.

## Results: 18 tasks, three attempts each, per setup

| | Other libraries | Hooklink 1.7 preview | 1.7 with docs server |
|---|---|---|---|
| Passed | 54 of 54 | 52 of 54 | 54 of 54 |
| Cost per passing task | $0.176 | $0.141 | $0.130 |
| Median agent time | 25.3 s | 23.8 s | 22.9 s |
| Mean agent time | 48.1 s | 25.6 s | 25.8 s |
| Lines written per task* | 78 | 31 | 31 |
| Code written per task* | 2.75 kB | 1.15 kB | 1.12 kB |

| Change from other libraries (95% range) | Hooklink 1.7 | With docs server |
|---|---|---|
| Cost per passing task | -20% (-33% to -3%) | -27% (-35% to -17%) |
| Agent time, task by task | -29% (-44% to -12%) | -29% (-43% to -14%) |

*34 attempts per setup whose code was kept and passed on all three. Nonblank lines in source files added or changed, tests left out.

Cost is estimated at API rates. The mean time of the other libraries includes a few long runs, which is why it sits far above the median.

## How it was run
- The same prompts for every setup: Hooklink's 18 public development exercises with library names removed. One asks for chart numbers in a table and one says a saved theme is JSON.
- Other libraries: usehooks-ts, React Hook Form, Zod, Radix UI, TanStack Table, PapaParse, decimal.js, Recharts and react-dropzone.
- Each Hooklink attempt was told to read the package's AGENTS.md; each other attempt was told to read the package README. The docs server setup used the server in place of that line.
- A pass needs strict TypeScript and working behavior. Required Hooklink imports were removed from the checks.
- Before the paid runs, a correct answer to every task passed on both sets of checks.

## What we fixed along the way
Checks that only fitted Hooklink's way of working failed correct answers built with other libraries: an app's background worker, a menu that closes a moment after the click, a custom dropdown and a chart that sizes itself to its container. The checks were changed, four tasks were run again on every setup, and kept apps were graded again without new runs.

One of those reruns (the chart task, round 2) also replaced a real TypeScript failure in each Hooklink setup. Counting the first attempts, Hooklink passed 51 of 54 and 53 of 54 with the docs server.

Hooklink's two remaining failures changed a typed amount from "5.5" to "5.50".

## Limits
One model, small development tasks and no held-out tasks. The preview measured here predates the latest performance changes. Do not pool these figures with the 1.6 comparison, which used different prompts.
