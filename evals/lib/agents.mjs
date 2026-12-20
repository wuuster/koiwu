// How each agent is started on one task, and what is read back from its output.
// Every adapter returns { exitCode, timedOut, ms, tokens, costUsd, turns, opened, version, log }.
// `opened` lists the files under node_modules/@koiwu that the agent read or searched, which shows whether it found the docs.
import { cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { run, sh } from './common.mjs';

const KOIWU = /node_modules\/@koiwu\/[\w.-]+(?:\/[\w./-]*)?/g;

function koiwuPaths(text) {
  return [...new Set(String(text).match(KOIWU) ?? [])].map((p) => p.replace(/[.,:;)]+$/, ''));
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
      const events = result.stdout
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          try {
            return JSON.parse(line);
          } catch {
            return null;
          }
        })
        .filter(Boolean);
      const opened = new Set();
      for (const event of events) {
        if (event.type !== 'assistant') continue;
        for (const part of event.message?.content ?? []) {
          if (part.type === 'tool_use') for (const p of koiwuPaths(JSON.stringify(part.input))) opened.add(p);
        }
      }
      const final = events.findLast((e) => e.type === 'result') ?? {};
      const usage = final.usage ?? {};
      return {
        exitCode: result.code,
        timedOut: result.timedOut,
        ms: result.ms,
        tokens: {
          input: (usage.input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0),
          output: usage.output_tokens ?? 0,
        },
        costUsd: final.total_cost_usd ?? null,
        turns: final.num_turns ?? null,
        error: final.is_error ? String(final.result ?? 'error') : null,
        model: Object.keys(final.modelUsage ?? {})[0] ?? model ?? null,
        opened: [...opened],
        log: result.stdout + result.stderr,
      };
    },
  },

  /** Codex CLI. workspace-write keeps writes in the app and has no network for commands. */
  codex: {
    version: () => sh('codex', ['--version'], { check: false }).stdout.trim(),
    async run({ appDir, prompt, model, timeoutMs }) {
      const args = ['exec', '--json', '--skip-git-repo-check', '--sandbox', 'workspace-write', '-C', appDir];
      if (model) args.push('-m', model);
      args.push(prompt);
      const result = await run('codex', args, { cwd: appDir, env: offlineEnv(), timeoutMs });
      const opened = new Set();
      let input = 0;
      let output = 0;
      let turns = 0;
      for (const line of result.stdout.split('\n')) {
        if (!line.trim()) continue;
        let event;
        try {
          event = JSON.parse(line);
        } catch {
          continue;
        }
        if (event.type === 'turn.completed') {
          turns++;
          input += event.usage?.input_tokens ?? 0;
          output += event.usage?.output_tokens ?? 0;
        }
        if (event.type?.startsWith('item.')) for (const p of koiwuPaths(JSON.stringify(event.item ?? {}))) opened.add(p);
      }
      return {
        exitCode: result.code,
        timedOut: result.timedOut,
        ms: result.ms,
        tokens: { input, output },
        costUsd: null,
        turns,
        error: result.code === 0 ? null : result.stderr.slice(-2000),
        model: model ?? null,
        opened: [...opened],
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
      return { exitCode: 0, timedOut: false, ms: Date.now() - started, tokens: null, costUsd: null, turns: 0, opened: [], log: '' };
    },
  },

  /** Not an agent: changes nothing, or applies the task's known wrong answer. Checks that the grader fails it. */
  noop: {
    version: () => 'no change (or the known wrong answer)',
    async run({ appDir, task }) {
      const started = Date.now();
      if (existsSync(join(task.dir, 'wrong'))) cpSync(join(task.dir, 'wrong'), appDir, { recursive: true });
      return { exitCode: 0, timedOut: false, ms: Date.now() - started, tokens: null, costUsd: null, turns: 0, opened: [], log: '' };
    },
  },
};
