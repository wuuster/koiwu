# Agent evals

Do coding agents use Hooklink better when its docs ship inside the packages? These evals answer that with numbers: each agent gets a small app with Hooklink installed, one task, and no way to browse the docs site, and hidden tests then grade what it wrote.

## Planning a lower-cost comparison

Use the same prepared `bundled` install, model, CLI version, task set and concurrency on both sides. Prepare it once after changing the fixture or packages. To keep the app from finding packages in a parent workspace, set `HOOKLINK_EVAL_WORK` to a fresh directory outside the checkout before preparing and keep that setting for the run.

| Question | Control | Candidate | Only change |
|---|---|---|---|
| Does the installed docs server help? | `bundled` | `mcp-bundled` | Claude Code can call the MCP server from the prepared AI package. The older `mcp` arm still uses baseline packages and the checkout's server. |

Start with one repeat on the development tasks. These commands plan the work without installing anything, writing results or starting an agent. The assumed $0.17 per run comes from the 1.3 history. Substitute a recent rate for the model being evaluated.

```bash
for arm in bundled mcp-bundled; do
  node evals/run.mjs --dry-run --arm "$arm" --tasks dev --repeats 1 --cost-per-run 0.17
done
```

With 24 development tasks this plans 48 attempts across both arms, estimated at $8.16. One repeat is exploratory. If the comparison merits more runs, reuse the first repeat and add `--first-repeat 2 --repeats 4` in fresh output folders. Keep the same setup and include all folders when reporting. Check pass rates and failures before interpreting savings.

- A paid agent (`claude` or `codex`) needs a limit, or nothing starts: `--max-runs N`, or on Claude Code `--stop-after-usd D`. `--max-runs N` rejects the entire invocation before launch if the number of planned attempts exceeds N. Dry runs, `reference` and `noop` need no limit.
- `--stop-after-usd D` on Claude Code stops launching tasks once reported costs reach D or an attempt returns no usable cost. **Spend can exceed D.** Running jobs finish, and the last job alone can cross D. Use `--concurrency 1` to minimize overshoot. The threshold resets on each invocation. Check the recorded tasks and repeats before resuming a partial batch.
- Each invocation needs a new results folder. Unknown or repeated runner flags and missing grader executables fail before a paid attempt.

Compare saved results with `node evals/report.mjs --against bundled evals/results/claude-bundled-* evals/results/claude-mcp-bundled-*`. The default comparison arm remains `baseline`.

The **All attempts** table includes excluded attempts and retries. It separates reported spend from unknown costs and shows median agent, grading and total time per attempt. Concurrent attempts overlap, so adding their times overstates elapsed batch time. Historical `ms` still measures the agent. New records include `setupMs`, `gradeMs`, `cleanupMs` and `totalMs`. Claude's `cache.read` and `cache.created` are already included in `tokens.input`. Newly prepared installs record a SHA-256 digest of each package tarball to identify different builds with the same version.

## What is compared

| Arm | What the agent has | What it tells you |
|---|---|---|
| `baseline` | The 1.2.1 packages (core 1.2.0, ui 0.1.0, data 0.1.1): README and type declarations | How well agents do today |
| `bundled` | The 1.3 packages, with `AGENTS.md` and `docs/` in each | Whether bundling alone helps |
| `pointer` | The 1.3 packages, plus one line in the app's own `AGENTS.md` that points at them | Whether discovery is the real gap |

The evals run on Claude Code (`claude -p`). The harness can also run Codex CLI (`codex exec`), but since 2026-12-21 Codex is left out of the results, because it could not be run reliably.

**What is reported:** there is no fixed bar. The docs arms are expected to do better than Baseline, and the report says where the numbers are: for Bundled and Pointer against Baseline, the pass rate difference in points and the change per task in cost, turns and time, each with its 95% interval, read as better, worse, no change, or within noise. Task areas that pass less often than on Baseline are flagged. If only the pointer arm improves, the pointer line becomes part of getting started.

The plan first set a bar of 15 percentage points of pass rate, then briefly 15% less cost per task. A first pass showed every arm passing nearly every task, so a fixed pass line said little; what the docs change is mostly how much work the agent spends finding the answer.

## From 1.5

The arms change: a run compares a release with the one before.

| Arm | What the agent has |
|---|---|
| `baseline` | The 1.3 packages, which have their docs |
| `bundled` | The 1.5 packages, the AI package included |
| `pointer` | The 1.5 packages and the pointer line |
| `mcp` | The 1.3 packages and the MCP server built from this checkout, on the 18 development tasks of 1.3 (`--tasks dev13`) |

Four tasks in the `ai` area were written before the AI package's code, one of them held out. Their prompts say only what the person wants: `selftest.mjs` fails a `noNames` task whose prompt names a package, hook, component or file. Their tests find things by role, and the app's `src/model.ts` stands in for a model, so no run needs a model key.

```bash
node evals/prepare.mjs --arm baseline --npm 1.3.0,0.2.0,0.2.0
node evals/prepare.mjs --arm bundled
node evals/run.mjs --agent claude --arm mcp --tasks dev13 --model <model id> --max-runs 90 --out evals/results/claude-mcp
node evals/report.mjs evals/results/claude-* --previous <1.3 bundled results folder>
```

Four more `ai` tasks cover the streaming, chat and form pieces: stopping a streamed answer, following it, filling a form from a model and `useChat` messages (held out). Unlike the first four, **they were written after the code they test**, by the same author, so read their results with that in mind.

Agent runs cost money, and none has been made for 1.5: runs happen as needed. Not done yet: the second, plainer wording of the 1.3 development prompts (their hidden tests look for exact names and would need loosening first), and the check that Baseline does not already pass the AI tasks cheaply.

## Results for 1.3

[history/1.3.md](history/1.3.md) has the full results: 360 valid runs on Claude Code (Sonnet), 24 tasks, 3 arms, 5 repeats, run on 2026-12-21.

- **Pass rate:** unchanged. Every arm passes every development task; on the held-out tasks the docs arms are 3.3 points lower, within noise, all from one task (`forms-05-username-check`, which no arm solved with `useValidation`).
- **Pointer:** 12.1% cheaper per task on the development tasks and 15.0% cheaper on the held-out ones, both clearly outside noise. That is why each README's Install section now shows the pointer line.
- **Bundled:** 2.4% and 3.9% cheaper, within noise. Claude opened the bundled docs in about a third of runs without the pointer line.

Later runs, as needed, use the same tasks and compare against these numbers.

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
3. **Imports:** `src/` imports the Hooklink API the task is about (and its stylesheet, where the task needs one), so a hand-rolled answer that happens to pass the tests still fails.

TypeScript runs with no emit alongside Vitest. Both finish before the imports check and cleanup. On a machine with little memory, lower `--concurrency` to limit the number of apps graded at once.

Each task runs 5 times per arm. Each run records whether it passed, its cost as Claude Code reports it, its turns, its time and its tokens.

**How the change is measured:** for each task, the arm's mean cost over its runs is divided by Baseline's. The change is the geometric mean of those ratios across tasks, minus one, so every task counts the same however much it costs. The 95% interval comes from a seeded bootstrap that draws the tasks again and, within each task, the runs again (`lib/stats.mjs`). Turns and time are measured the same way; time varies about four times as much between runs as cost does, so its interval is the widest. The pass rate difference is the mean over tasks of each task's pass rate on the arm minus Baseline's, with the same bootstrap. With 5 repeats the cost intervals in the 1.3 results were about ±8% on the development tasks; more repeats narrow them little, because most of the spread comes from tasks differing from each other.

**Reading the docs:** a run "read a docs page" when its contents came back to the agent: a file it read (Claude Code's Read tool, or `cat`, `head`, `sed` and the like on the file), or a file whose lines a search printed. Listing a folder, or a search that only names files, does not count. The report shows the share of runs that read an `AGENTS.md` or a page in a `docs/` folder. Results written before this was recorded fall back to the files their tool calls named.

A run that never started or whose every tool call failed is excluded from scoring. It still counts toward recorded spend and elapsed time. The report lists unresolved exclusions under "Left out" with the reason.

## Running them

You need Node 22 or newer, network access while preparing (to install the fixture app), and Claude Code (`claude`) signed in, plus Codex CLI (`codex`) if you also run it. During a run the agent's web tools are off, npm is offline, and Codex runs in its `workspace-write` sandbox, which has no network for commands. Claude Code's `curl`, `wget` and `npm install` are refused. The agents still reach their own model APIs.

```bash
npm ci

# 1. Install each arm once. The baseline is built from the 1.2.1 commit (the decimal fix; ac4e8d2 on master),
#    or taken from npm once 1.2.1 is published.
node evals/prepare.mjs --arm baseline --ref ac4e8d2
#   or: node evals/prepare.mjs --arm baseline --npm 1.2.0,0.1.0,0.1.1
node evals/prepare.mjs --arm bundled

# 2. Check the tasks and the grader, with no agent (also run in CI).
node evals/selftest.mjs --arm bundled

# 3. The baseline first, then the docs arms. Pin the model so runs compare.
for arm in baseline bundled pointer; do
  node evals/run.mjs --agent claude --arm $arm --repeats 5 --tasks dev --model <model id> --max-runs 120 --out evals/results/claude-$arm
done
#   To add to an earlier pass with 2 repeats, run repeats 3 to 5 and give the report both folders:
#   node evals/run.mjs --agent claude --arm $arm --first-repeat 3 --repeats 3 --tasks dev --model <model id> --max-runs 72 --out evals/results/claude-$arm-r3

# 4. At the end, once: the held-out tasks.
for arm in baseline bundled pointer; do
  node evals/run.mjs --agent claude --arm $arm --repeats 5 --tasks heldout --model <model id> --max-runs 40 --out evals/results/claude-$arm-heldout
done

# 5. The report: development and held-out tasks apart, each docs arm against Baseline.
node evals/report.mjs evals/results/* --out evals/results/report.md
```

Codex runs in its own `workspace-write` sandbox by default. That sandbox cannot start inside another one (a container, or a tool that is itself sandboxed), and every command then fails with `sandbox-exec: sandbox_apply: Operation not permitted`. On a machine that is already isolated, such as a VM or a container, pass `--codex-sandbox none` to run Codex without its own sandbox; its commands then also have the network. Codex also needs to write its own state folder (`~/.codex`, or `CODEX_HOME`).

`run.mjs` takes `--concurrency` (2 by default), `--timeout` in minutes per run (15), `--tasks` (`dev`, `heldout`, `all`, or task ids), `--first-repeat` (1) to number repeats from a later one, and `--keep` to leave each app on disk for a look. Use the same model and the same prepared arms for every folder you report together. Results land in `<out>/results.jsonl`, one line per run, with `meta.json` (CLI version, model, the exact package versions installed) and each run's log in `<out>/logs/`.

### Cost and time

On Claude Code with Sonnet, a run cost about $0.14 to $0.19 in the 1.3 results ($61.95 for all 360 runs) and took about 20 seconds plus 3 seconds of grading. The development tasks at 5 repeats are 270 runs, about $48 and 80 minutes at a concurrency of 2. Adding repeats 3 to 5 to a pass with 2 repeats is 162 runs, about $29. The held-out tasks add 90 runs, about $16. While working on the docs, `--repeats 2` on the development tasks (108 runs) is enough to see a direction; use 5 for the numbers you publish.

## Known limits

- One person wrote the tasks and the docs. The tasks came first and six are held out, but two recipes in the core package's `docs/recipes.md` (a search box kept in the URL, a theme that renders on the server) cover the same ground as two development tasks. The held-out results are the check on that.
- Cost depends on the model and its prices, so compare arms run with the same model at the same time, never against an old report.
- "No network" means no web tools and offline npm, not a sealed network: the agents need their APIs. A stricter run can wrap `run.mjs` in a container that allows only the API hosts.
- The tests run in jsdom. They check behaviour a browser would show (focus, roles, live regions, URLs, storage), not layout or real screen readers.
