// Checks the tasks and the grader, with no agent: every reference answer must pass, and an empty or
// known-wrong answer must fail. Run it after changing a task or the packages. CI runs it on the bundled install.
//
//   node evals/selftest.mjs --arm bundled
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadTasks, namesIn, parseArgs, sh } from './lib/common.mjs';

const args = parseArgs(process.argv.slice(2), { arm: 'bundled' });
const out = join(process.env.RUNNER_TEMP ?? '/tmp', `hooklink-selftest-${Date.now()}`);
const read = (folder) =>
  readFileSync(join(folder, 'results.jsonl'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line));

// A prompt that names the API would measure reading the prompt, not finding the API.
const named = loadTasks().filter((task) => task.noNames && namesIn(task.prompt).length);
if (named.length) {
  console.error(named.map((task) => `${task.id}: the prompt names ${namesIn(task.prompt).join(', ')}`).join('\n'));
  process.exit(1);
}

for (const agent of ['reference', 'noop']) {
  sh('node', [join('evals', 'run.mjs'), '--agent', agent, '--arm', String(args.arm), '--tasks', 'all', '--repeats', '1', '--concurrency', '4', '--out', join(out, agent)], { stdio: 'inherit' });
}
const wrong = [
  ...read(join(out, 'reference')).filter((r) => !r.pass).map((r) => `${r.task}: the reference answer fails\n${r.problems.join('\n')}${r.failure ?? ''}`),
  ...read(join(out, 'noop')).filter((r) => r.pass).map((r) => `${r.task}: an empty or wrong answer passes`),
];
if (wrong.length) {
  console.error(wrong.join('\n\n'));
  process.exit(1);
}
console.log('Every reference answer passes, and every empty or wrong answer fails.');
