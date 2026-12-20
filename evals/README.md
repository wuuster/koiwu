# Agent evals

Do coding agents use HookLink better when its docs ship inside the packages? These evals answer that with numbers: each agent gets a small app with HookLink installed, one task, and no way to browse the docs site, and hidden tests then grade what it wrote.

## What is compared

| Arm | What the agent has | What it tells you |
|---|---|---|
| `baseline` | The 1.2.1 packages (core 1.2.0, ui 0.1.0, data 0.1.1): README and type declarations | How well agents do today |
| `bundled` | The 1.3 packages, with `AGENTS.md` and `docs/` in each | Whether bundling alone helps |
| `pointer` | The 1.3 packages, plus one line in the app's own `AGENTS.md` that points at them | Whether discovery is the real gap |

The agents are Claude Code (`claude -p`) and Codex CLI (`codex exec`). The bar for releasing 1.3: on each agent, the Bundled pass rate is at least **15 percentage points** above Baseline, on the development tasks. If only the pointer arm clears it, the pointer line becomes part of getting started.

## Tasks

24 tasks in `tasks/`, written before the docs. Six are held out (`"heldOut": true`): they are not looked at while the docs are improved, and run once at the end.

| Area | Tasks | Held out |
|---|---|---|
| Picking a hook | search box in the URL, theme in `localStorage`, menu that closes outside, copy link | poll while the tab is visible |
| Forms | invoice with lines, accessible sign-up, auto-saving note, three-step checkout | username checked on the server |
| UI components | settings page, price as a decimal string, photo upload with limits | country combobox |
| Accessibility | custom modal, announced result count, drawer that locks the page | toolbar with one Tab stop |
| Data | exact total of 4-place amounts, largest payments sorted and filtered | count and total of paid orders |
| Charts | revenue by city | |
| Server rendering | theme that renders on the server | responsive navigation |

Each task folder has `prompt.md` (all the agent sees), `task.json` (area, the traps it checks, what it must import), `hidden/` (the tests, copied in only after the agent is done), `reference/` (an answer that passes) and sometimes `wrong/` (a plausible answer that must fail, such as a `decimal` column with no `scale`).

## How a run is graded

A run passes when all three hold:

1. **Types:** `tsc --strict` over `src/`, with the grader's own tsconfig.
2. **Tests:** the hidden tests pass, with the grader's own Vitest config, in jsdom (or Node for server rendering). The data tasks run the engine in the test's thread, keeping the options the app passed.
3. **Imports:** `src/` imports the HookLink API the task is about (and its stylesheet, where the task needs one), so a hand-rolled answer that happens to pass the tests still fails.

The headline number is the pass rate in percent per agent and arm. Each task runs 5 times per agent and arm, and the report shows the spread between repeats. Each run also records its time, tokens, cost where the CLI reports it, and the paths under `node_modules/@koiwu` that its tool calls named or their results returned. A run "read the docs" when any of them is an `AGENTS.md` or in a `docs/` folder.

A run that never started (a failed sign-in, a CLI that could not start: no tokens used) or whose every tool call failed (a sandbox that could not start) says nothing about the docs. The report leaves those runs out of every rate and lists them under "Left out", with the reason, so they can be run again.

## Running them

You need Node 22 or newer, network access while preparing (to install the fixture app), and the agent CLIs signed in: `claude` (Claude Code) and `codex` (Codex CLI). During a run the agent's web tools are off, npm is offline, and Codex runs in its `workspace-write` sandbox, which has no network for commands. Claude Code's `curl`, `wget` and `npm install` are refused. The agents still reach their own model APIs.

```bash
npm ci

# 1. Install each arm once. The baseline is built from the 1.2.1 commit (the decimal fix; ac4e8d2 on master),
#    or taken from npm once 1.2.1 is published.
node evals/prepare.mjs --arm baseline --ref ac4e8d2
#   or: node evals/prepare.mjs --arm baseline --npm 1.2.0,0.1.0,0.1.1
node evals/prepare.mjs --arm bundled

# 2. Check the tasks and the grader, with no agent (also run in CI).
node evals/selftest.mjs --arm bundled

# 3. The baseline first, then the docs arms, for each agent. Pin the model so runs compare.
for agent in claude codex; do
  for arm in baseline bundled pointer; do
    node evals/run.mjs --agent $agent --arm $arm --repeats 5 --tasks dev --model <model id> --out evals/results/$agent-$arm
  done
done

# 4. At the end, once: the held-out tasks.
for agent in claude codex; do
  for arm in baseline bundled pointer; do
    node evals/run.mjs --agent $agent --arm $arm --repeats 5 --tasks heldout --model <model id> --out evals/results/$agent-$arm-heldout
  done
done

# 5. The report, with the verdict on the 15-point bar.
node evals/report.mjs evals/results/* --out evals/results/report.md
```

Codex runs in its own `workspace-write` sandbox by default. That sandbox cannot start inside another one (a container, or a tool that is itself sandboxed), and every command then fails with `sandbox-exec: sandbox_apply: Operation not permitted`. On a machine that is already isolated, such as a VM or a container, pass `--codex-sandbox none` to run Codex without its own sandbox; its commands then also have the network. Codex also needs to write its own state folder (`~/.codex`, or `CODEX_HOME`).

`run.mjs` takes `--concurrency` (2 by default), `--timeout` in minutes per run (15), `--tasks` (`dev`, `heldout`, `all`, or task ids) and `--keep` to leave each app on disk for a look. Results land in `<out>/results.jsonl`, one line per run, with `meta.json` (CLI version, model, the exact package versions installed) and each run's log in `<out>/logs/`.

### Cost and time

A full pass is 720 runs: 24 tasks × 3 arms × 2 agents × 5 repeats. While working on the docs, `--repeats 2` on the development tasks (216 runs) is enough to see a direction; use 5 for the numbers you publish.

## Known limits

- One person wrote the tasks and the docs. The tasks came first and six are held out, but two recipes in the core package's `docs/recipes.md` (a search box kept in the URL, a theme that renders on the server) cover the same ground as two development tasks. The held-out results are the check on that.
- "No network" means no web tools and offline npm, not a sealed network: the agents need their APIs. A stricter run can wrap `run.mjs` in a container that allows only the API hosts.
- The tests run in jsdom. They check behaviour a browser would show (focus, roles, live regions, URLs, storage), not layout or real screen readers.
