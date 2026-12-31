// How each agent is started on one task, and what is read back from its output.
// Every adapter returns { exitCode, timedOut, ms, tokens, costUsd, turns, error, model, opened, seen, read, toolCalls, toolErrors, sandboxBlocked, log }.
// `opened` lists the paths under node_modules/@koiwu that the agent's tool calls named (files read, folders searched or listed),
// and `seen` the paths that came back in tool results. `read` lists only the files whose contents came back: a file the
// agent read (a Read tool call, or cat, head, sed and the like), or a file whose lines a search printed. A folder listing
// or a list of file names does not count, so `read` is what says whether the agent read the docs.
import { cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { run, sh } from './common.mjs';

const KOIWU = /node_modules\/@koiwu\/[\w.-]+(?:\/[\w./-]*)?/g;
// What a sandboxed command prints when the sandbox itself cannot start, for example Codex's inside another sandbox.
const SANDBOX_BLOCKED = /sandbox_apply: Operation not permitted|sandbox-exec: .*not permitted|Landlock|seccomp.*(denied|failed)/i;

export function koiwuPaths(text) {
  return [...new Set((String(text).match(KOIWU) ?? []).map((p) => p.replace(/[.,:;)\\]+$/, '')))];
}

/** Whether a path is a file that holds docs: a package's AGENTS.md or a page in its docs folder. */
export const isDocsPage = (path) => /\/(AGENTS\.md|docs\/.+\.md)$/.test(path);

/** Whether a run read a docs page. Results written before `read` was recorded fall back to the files its tool calls named. */
export const readDocs = (record) => (record.read ?? (record.opened ?? []).filter((p) => /\.\w+$/.test(p))).some(isDocsPage);

// Commands that print a file's contents, and the "path:" or "path-12-" a search prints before each line it found.
const READ_COMMAND = /(^|[\s;&|("'`])(cat|head|tail|sed|less|more|bat|nl|awk)\s/;
const CONTENT_LINE = /(node_modules\/@koiwu\/[\w.-]+\/[\w./-]*\.\w+)(?::|-\d+-)/g;
const isFile = (path) => /\.\w+$/.test(path);
const contentLines = (text) => [...String(text).matchAll(CONTENT_LINE)].map((m) => m[1]);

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
  const read = new Set();
  const reading = new Map(); // tool_use id → the files that call reads, counted once its result comes back without an error
  let toolCalls = 0;
  let toolErrors = 0;
  let sandboxBlocked = false;
  const mcp = new Set(); // tool_use ids of calls to the Hooklink MCP server
  let mcpChars = 0;
  for (const event of events) {
    for (const part of event.message?.content ?? []) {
      if (event.type === 'assistant' && part.type === 'tool_use') {
        toolCalls++;
        if (part.name?.startsWith('mcp__hooklink__')) mcp.add(part.id);
        for (const p of koiwuPaths(JSON.stringify(part.input))) opened.add(p);
        if (part.name === 'Read') reading.set(part.id, koiwuPaths(part.input?.file_path ?? ''));
        else if (part.name === 'Bash' && READ_COMMAND.test(part.input?.command ?? '')) reading.set(part.id, koiwuPaths(part.input.command).filter(isFile));
      }
      if (event.type === 'user' && part.type === 'tool_result') {
        const text = typeof part.content === 'string' ? part.content : JSON.stringify(part.content ?? '');
        if (part.is_error) toolErrors++;
        if (mcp.has(part.tool_use_id)) mcpChars += (Array.isArray(part.content) ? part.content.map((c) => c.text ?? '').join('') : text).length;
        if (SANDBOX_BLOCKED.test(text)) sandboxBlocked = true;
        for (const p of koiwuPaths(text)) seen.add(p);
        if (!part.is_error) {
          for (const p of reading.get(part.tool_use_id) ?? []) read.add(p);
          for (const p of contentLines(text)) read.add(p);
        }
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
    // Keep input totals comparable with historical results. These are subsets of that total.
    cache: final.usage ? { read: usage.cache_read_input_tokens ?? 0, created: usage.cache_creation_input_tokens ?? 0 } : undefined,
    costUsd: final.total_cost_usd ?? null,
    turns: final.num_turns ?? null,
    error: final.is_error ? String(final.result ?? 'error') : null,
    model: Object.keys(final.modelUsage ?? {})[0] ?? null,
    opened: [...opened],
    seen: [...seen],
    read: [...read],
    toolCalls,
    toolErrors,
    sandboxBlocked,
    mcpCalls: mcp.size,
    mcpChars,
  };
}

/** Reads Codex CLI's `exec --json` output. */
export function parseCodex(stdout) {
  const opened = new Set();
  const seen = new Set();
  const read = new Set();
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
    if (!failed) {
      const command = Array.isArray(item.command) ? item.command.join(' ') : String(item.command ?? '');
      if (item.type === 'command_execution' && READ_COMMAND.test(command)) for (const p of koiwuPaths(command).filter(isFile)) read.add(p);
      for (const p of contentLines(result)) read.add(p);
    }
  }
  return { tokens: { input, output }, costUsd: null, turns, error, model: null, opened: [...opened], seen: [...seen], read: [...read], toolCalls, toolErrors, sandboxBlocked };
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
    version: () => sh('claude', ['--version']).stdout.trim(),
    async run({ appDir, prompt, model, timeoutMs, mcpServer, pluginDir }) {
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
        // Only the servers named here: whatever MCP servers the person running the evals has stay out of every arm.
        '--strict-mcp-config',
      ];
      if (mcpServer) args.push('--mcp-config', JSON.stringify({ mcpServers: { hooklink: { command: process.execPath, args: [mcpServer, '--root', appDir] } } }));
      // A plugin folder for this run only, such as the Claude Code plugin in the default-reach measure.
      if (pluginDir) args.push('--plugin-dir', pluginDir);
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
    version: () => sh('codex', ['--version']).stdout.trim(),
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
    free: true,
    version: () => 'reference solution',
    async run({ appDir, task }) {
      const started = Date.now();
      cpSync(join(task.dir, 'reference'), appDir, { recursive: true });
      return { exitCode: 0, timedOut: false, ms: Date.now() - started, tokens: null, costUsd: null, turns: 0, opened: [], seen: [], read: [], toolCalls: 0, toolErrors: 0, sandboxBlocked: false, log: '' };
    },
  },

  /** Not an agent: changes nothing, or applies the task's known wrong answer. Checks that the grader fails it. */
  noop: {
    free: true,
    version: () => 'no change (or the known wrong answer)',
    async run({ appDir, task }) {
      const started = Date.now();
      if (existsSync(join(task.dir, 'wrong'))) cpSync(join(task.dir, 'wrong'), appDir, { recursive: true });
      return { exitCode: 0, timedOut: false, ms: Date.now() - started, tokens: null, costUsd: null, turns: 0, opened: [], seen: [], read: [], toolCalls: 0, toolErrors: 0, sandboxBlocked: false, log: '' };
    },
  },
};
