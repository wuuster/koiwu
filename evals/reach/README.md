# Default reach

How often a coding agent uses Hooklink when it is installed but nobody mentions it. This is the roadmap's north
star as a number: an agent that reaches for Hooklink on its own, for an ordinary job, is what "the standard way agents
build interfaces" means in practice.

New in Hooklink 1.6. The harness is built and checked; no paid run has been made yet. Runs happen as needed, and
there is no bar: the numbers are reported where they are, to compare with later measures.

## What a run is

Each of the 7 tasks in `tasks/` asks for an ordinary piece of an app (a search box that doesn't filter on every
keystroke, a remembered dark-mode switch, a sign-up form with messages, a delete dialog that keeps focus, a payments
table with an exact total, a share button, an account menu) in words that name no package, hook or component. The
harness refuses a prompt that does (the same check as the `noNames` tasks in the main evals).

The agent works in the same app as the main evals, with every Hooklink package installed from this checkout. After
the run, the harness reads what the app's own code imports from Hooklink and records:

- **used:** an import from a Hooklink package; a stylesheet alone doesn't count, since it uses nothing;
- **fits:** an import of an export that does the task's job, from the task's `fits` list (such as `useDebounce` or
  `SearchField` for the search box);
- **typechecks:** the app still type checks. The report counts the runs that fit and type check;
- what it opened of the bundled docs, how many calls it made to the MCP server, and its cost, turns and time.

No behaviour is graded: a run that writes its own debounce counts as not using Hooklink, whether or not it works,
and a run that fits and type checks may still do the job wrongly. Grading whole apps is the app-build eval planned
for 1.7.

## Arms

| Arm | What the agent has besides the installed packages |
| --- | --- |
| `installed` | Nothing: the app's `AGENTS.md` doesn't mention Hooklink |
| `pointer` | The pointer line that `hooklink init` writes, in `AGENTS.md` |
| `plugin` | The Claude Code plugin's skills, and the local MCP server |
| `mcp` | The local MCP server alone |

`plugin` and `mcp` run on Claude Code only. Runs have no network, so the plugin's hosted server is swapped for the
local one, given the same way in both arms; they differ only by the plugin's skills.

## Running it

```bash
node evals/prepare.mjs --arm bundled
npm run build --workspace react-hooklink-ai
node evals/reach.mjs --dry-run --repeats 5
node evals/reach.mjs --agent claude --arm installed --model <model id> --repeats 5 --max-runs 35
node evals/reach.mjs --agent claude --arm pointer --model <model id> --repeats 5 --max-runs 35
node evals/reach.mjs --agent claude --arm plugin --model <model id> --repeats 5 --max-runs 35
node evals/reach.mjs --agent claude --arm mcp --model <model id> --repeats 5 --max-runs 35
node evals/reach-report.mjs evals/results/reach-claude-*
```

A run with `claude` or `codex` costs money, so it needs `--max-runs N` and is refused without it. `--dry-run` prints the
number of runs and a rough cost: all four arms with 5 repeats is 140 runs, about $49 at $0.35 a
run. The 1.3 task runs averaged $0.17 on Sonnet; these prompts ask for more, so expect more than that.

`--agent fake-hooklink` and `--agent fake-plain` check the harness end to end at no cost: they copy a task's
`hooklink/` or `plain/` answer into the app, with no model. `evals/lib/reach.test.mjs` tests the parts without an
agent.
