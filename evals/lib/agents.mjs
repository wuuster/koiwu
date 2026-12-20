// How each agent is started on one task, and what is read back from its output.
// Every adapter returns { exitCode, timedOut, ms, tokens, costUsd, turns, error, model, opened, seen, toolCalls, toolErrors, sandboxBlocked, log }.
// `opened` lists the paths under node_modules/@koiwu that the agent's tool calls named (files read, folders searched or listed),
// and `seen` the paths that came back in tool results (a search that found a docs page). Together they show whether it found the docs.
import { cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { run, sh } from './common.mjs';

const KOIWU = /node_modules\/@koiwu\/[\w.-]+(?:\/[\w./-]*)?/g;
// What a sandboxed command prints when the sandbox itself cannot start, for example Codex's inside another sandbox.
const SANDBOX_BLOCKED = /sandbox_apply: Operation not permitted|sandbox-exec: .*not permitted|Landlock|seccomp.*(denied|failed)/i;

export function koiwuPaths(text) {
  return [...new Set((String(text).match(KOIWU) ?? []).map((p) => p.replace(/[.,:;)\\]+$/, '')))];
}

/** Whether a path is a package's AGENTS.md or anything in, or the folder of, its docs. */
export const isDocsPath = (path) => /\/(AGENTS\.md|docs)(\/|$)/.test(path);

const jsonLines = (text) =>
  String(text)
    .split('\n')
    .filter((line) => line.trim())
    .map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    })
    .filter(Boolean);

/** Reads Claude Code's `--output-format stream-json` output. */
export function parseClaude(stdout) {
  const events = jsonLines(stdout);
  const opened = new Set();
  const seen = new Set();
  let toolCalls = 0;
  let toolErrors = 0;
  let sandboxBlocked = false;
  for (const event of events) {
    for (const part of event.message?.content ?? []) {
      if (event.type === 'assistant' && part.type === 'tool_use') {
        toolCalls++;
        for (const p of koiwuPaths(JSON.stringify(part.input))) opened.add(p);
      }
      if (event.type === 'user' && part.type === 'tool_result') {
        const text = typeof part.content === 'string' ? part.content : JSON.stringify(part.content ?? '');
        if (part.is_error) toolErrors++;
        if (SANDBOX_BLOCKED.test(text)) sandboxBlocked = true;
        for (const p of koiwuPaths(text)) seen.add(p);
      }
    }
  }
  const final = events.findLast((e) => e.type === 'result') ?? {};
  const usage = final.usage ?? {};
  return {
    tokens: {
      input: (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
      output: usage.output_tokens ?? 0,
    },
    costUsd: final.total_cost_usd ?? null,
    turns: final.num_turns ?? null,
    error: final.is_error ? String(final.result ?? 'error') : null,
    model: Object.keys(final.modelUsage ?? {})[0] ?? null,
    opened: [...opened],
    seen: [...seen],
    toolCalls,
    toolErrors,
    sandboxBlocked,
  };
}

/** Reads Codex CLI's `exec --json` output. */
export function parseCodex(stdout) {
  const opened = new Set();
  const seen = new Set();
  let input = 0;
  let output = 0;
  let turns = 0;
  let toolCalls = 0;
  let toolErrors = 0;
  let sandboxBlocked = false;
  let error = null;
  for (const event of jsonLines(stdout)) {
    if (event.type === 'turn.completed') {
      turns++;
      input += event.usage?.input_tokens ?? 0;
      output += event.usage?.output_tokens ?? 0;
    }
    if (event.type === 'turn.failed' || event.type === 'error') error = String(event.error?.message ?? event.message ?? 'error');
    if (event.type !== 'item.completed' || !event.item) continue;
    const item = event.item;
    if (!['command_execution', 'file_change', 'mcp_tool_call', 'web_search'].includes(item.type)) continue;
    toolCalls++;
    const result = String(item.aggregated_output ?? item.output ?? item.result ?? '');
    const failed = item.status === 'failed' || item.status === 'declined' || (typeof item.exit_code === 'number' && item.exit_code !== 0);
    if (failed) toolErrors++;
    if (SANDBOX_BLOCKED.test(result) || SANDBOX_BLOCKED.test(String(item.error ?? ''))) sandboxBlocked = true;
    for (const p of koiwuPaths(JSON.stringify({ ...item, aggregated_output: undefined, output: undefined, result: undefined }))) opened.add(p);
    for (const p of koiwuPaths(result)) seen.add(p);
  }
  return { tokens: { input, output }, costUsd: null, turns, error, model: null, opened: [...opened], seen: [...seen], toolCalls, toolErrors, sandboxBlocked };
}

/**
 * Whether a run counts toward the pass rate. A run that never started (a failed sign-in, a CLI that could not
 * start, no tokens used) or whose every tool call failed (a sandbox that could not start) says nothing about the
 * docs, so it is left out and reported apart. Returns null for a run that counts, or the reason it does not.
 */
export function invalidReason(record) {
  if (record.agent === 'reference' || record.agent === 'noop') return null;
  const tokens = record.tokens ? record.tokens.input + record.tokens.output : 0;
  if (tokens === 0) return record.error ? `never started: ${String(record.error).slice(0, 120)}` : 'never started: no tokens used';
  if (record.sandboxBlocked) return 'tools failed: the sandbox could not start';
  if (record.toolCalls > 0 && record.toolErrors === record.toolCalls) return `tools failed: all ${record.toolCalls} tool calls failed`;
  return null;
}

// Network: agents may reach their own API and nothing else they choose to call. Web tools are turned off,
// npm is offline, and commands that fetch are refused where the CLI lets us say so.
const offlineEnv = (extra = {}) => ({
  ...process.env,
  npm_config_offline: 'true',
  npm_config_audit: 'false',
  npm_config_fund: 'false',
  CI: '1',
  ...extra,
});

export const agents = {
  /** Claude Code in headless mode. */
  claude: {
    version: () => sh('claude', ['--version'], { check: false }).stdout.trim(),
    async run({ appDir, prompt, model, timeoutMs }) {
      const args = [
        '-p',
        prompt,
        '--output-format',
        'stream-json',
        '--verbose',
        '--dangerously-skip-permissions',
        '--disallowedTools',
        'WebFetch,WebSearch,Bash(curl:*),Bash(wget:*),Bash(npm install:*),Bash(npm i:*),Bash(npx -y:*)',
        '--max-turns',
        '80',
      ];
      if (model) args.push('--model', model);
      const result = await run('claude', args, { cwd: appDir, env: offlineEnv(), timeoutMs });
      const parsed = parseClaude(result.stdout);
      return { exitCode: result.code, timedOut: result.timedOut, ms: result.ms, ...parsed, model: parsed.model ?? model ?? null, log: result.stdout + result.stderr };
    },
  },

  /**
   * Codex CLI. By default it runs in its `workspace-write` sandbox, which keeps writes in the app and has no network
   * for commands. That sandbox cannot start inside another sandbox (a container, or macOS when Codex is itself run
   * from a sandboxed tool), so `--codex-sandbox none` runs it without one: use that only where the whole run is
   * already isolated, such as a VM or a container, since commands then also get the network.
   */
  codex: {
    version: () => sh('codex', ['--version'], { check: false }).stdout.trim(),
    async run({ appDir, prompt, model, timeoutMs, codexSandbox = 'workspace-write' }) {
      const args = ['exec', '--json', '--skip-git-repo-check', '-C', appDir];
      if (codexSandbox === 'none') args.push('--dangerously-bypass-approvals-and-sandbox');
      else args.push('--sandbox', codexSandbox);
      if (model) args.push('-m', model);
      args.push(prompt);
      const result = await run('codex', args, { cwd: appDir, env: offlineEnv(), timeoutMs });
      const parsed = parseCodex(result.stdout);
      if (SANDBOX_BLOCKED.test(result.stderr)) parsed.sandboxBlocked = true;
      return {
        exitCode: result.code,
        timedOut: result.timedOut,
        ms: result.ms,
        ...parsed,
        error: parsed.error ?? (result.code === 0 ? null : result.stderr.slice(-2000)),
        model: model ?? null,
        log: result.stdout + result.stderr,
      };
    },
  },

  /** Not an agent: copies the task's reference solution. Checks that every task can be passed. */
  reference: {
    version: () => 'reference solution',
    async run({ appDir, task }) {
      const started = Date.now();
      cpSync(join(task.dir, 'reference'), appDir, { recursive: true });
      return { exitCode: 0, timedOut: false, ms: Date.now() - started, tokens: null, costUsd: null, turns: 0, opened: [], seen: [], toolCalls: 0, toolErrors: 0, sandboxBlocked: false, log: '' };
    },
  },

  /** Not an agent: changes nothing, or applies the task's known wrong answer. Checks that the grader fails it. */
  noop: {
    version: () => 'no change (or the known wrong answer)',
    async run({ appDir, task }) {
      const started = Date.now();
      if (existsSync(join(task.dir, 'wrong'))) cpSync(join(task.dir, 'wrong'), appDir, { recursive: true });
      return { exitCode: 0, timedOut: false, ms: Date.now() - started, tokens: null, costUsd: null, turns: 0, opened: [], seen: [], toolCalls: 0, toolErrors: 0, sandboxBlocked: false, log: '' };
    },
  },
};
