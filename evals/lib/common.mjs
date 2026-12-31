// Shared paths and helpers for the eval scripts. Nothing here talks to an agent.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const EVALS = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const REPO = resolve(EVALS, '..');
export const WORK = process.env.HOOKLINK_EVAL_WORK ? resolve(process.env.HOOKLINK_EVAL_WORK) : join(EVALS, '.work');
export const TASKS = join(EVALS, 'tasks');
export const FIXTURE = join(EVALS, 'fixture');

export const ARMS = ['baseline', 'bundled', 'pointer', 'mcp', 'mcp-bundled'];
// Keep the historical mcp arm on baseline. mcp-bundled reuses the bundled install.
export const tarballArm = (arm) => (arm === 'baseline' || arm === 'mcp' ? 'baseline' : 'bundled');
export const usesMcp = (arm) => arm === 'mcp' || arm === 'mcp-bundled';

/** What a prompt of a `noNames` task may not say: it would tell the agent which API to reach for. */
const NAMES = [/hooklink|@koiwu/i, /\buse[A-Z]\w+/, /\b(ToolCall|DataTable|ErrorSummary|FileDrop)\b/, /\.(tsx?|css)\b|\bsrc\//, /`/];
export const namesIn = (prompt) => NAMES.map((pattern) => pattern.exec(prompt)?.[0]).filter(Boolean);

export const POINTER =
  'This app uses Hooklink. Before you use `@koiwu/react-hooklink`, `@koiwu/react-hooklink-ui`, `@koiwu/react-hooklink-data` or `@koiwu/react-hooklink-ai`, read the `AGENTS.md` in that package (`node_modules/@koiwu/<package>/AGENTS.md`).';

/** Reads every task, in id order. */
export function loadTasks() {
  return readdirSync(TASKS)
    .filter((id) => existsSync(join(TASKS, id, 'task.json')))
    .sort()
    .map((id) => {
      const task = JSON.parse(readFileSync(join(TASKS, id, 'task.json'), 'utf8'));
      if (task.id !== id) throw new Error(`tasks/${id}/task.json has id "${task.id}"`);
      return { ...task, dir: join(TASKS, id), prompt: readFileSync(join(TASKS, id, 'prompt.md'), 'utf8').trim() };
    });
}

/** `all`, `dev` (not held out), `heldout`, `dev13` (the development tasks of 1.3, without the AI ones), or a comma-separated list of ids. */
export function pickTasks(which = 'dev') {
  const tasks = loadTasks();
  if (which === 'all') return tasks;
  if (which === 'dev') return tasks.filter((t) => !t.heldOut);
  if (which === 'dev13') return tasks.filter((t) => !t.heldOut && t.area !== 'ai');
  if (which === 'heldout') return tasks.filter((t) => t.heldOut);
  const ids = which.split(',');
  const missing = ids.filter((id) => !tasks.some((t) => t.id === id));
  if (missing.length) throw new Error(`No such task: ${missing.join(', ')}`);
  return tasks.filter((t) => ids.includes(t.id));
}

export function parseArgs(argv, defaults = {}) {
  const out = { ...defaults, _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) out._.push(arg);
    else if (arg.includes('=')) out[arg.slice(2, arg.indexOf('='))] = arg.slice(arg.indexOf('=') + 1);
    else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) out[arg.slice(2)] = argv[++i];
    else out[arg.slice(2)] = true;
  }
  return out;
}

export function sh(cmd, args, options = {}) {
  const result = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options });
  if (options.check !== false && result.status !== 0) {
    throw new Error(`${cmd} ${args.join(' ')} failed (${result.status}):\n${result.stdout ?? ''}${result.stderr ?? ''}`);
  }
  return result;
}

/** Runs a command with a time limit; resolves with its output whatever the exit code. */
export function run(cmd, args, { cwd, env, timeoutMs, input } = {}) {
  return new Promise((resolvePromise) => {
    const started = Date.now();
    const child = spawn(cmd, args, { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    const timer = timeoutMs
      ? setTimeout(() => {
          timedOut = true;
          child.kill('SIGTERM');
          setTimeout(() => child.kill('SIGKILL'), 5000).unref();
        }, timeoutMs)
      : null;
    child.on('error', (error) => {
      if (timer) clearTimeout(timer);
      resolvePromise({ code: -1, stdout, stderr: stderr + String(error), timedOut, ms: Date.now() - started });
    });
    child.on('close', (code) => {
      if (timer) clearTimeout(timer);
      resolvePromise({ code, stdout, stderr, timedOut, ms: Date.now() - started });
    });
    if (input) child.stdin.end(input);
    else child.stdin.end();
  });
}

/** Every file under a folder, as paths relative to it, skipping node_modules and dot folders. */
export function listFiles(root, dir = '') {
  const out = [];
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) out.push(...listFiles(root, rel));
    else out.push(rel);
  }
  return out;
}
