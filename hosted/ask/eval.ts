// Asks the real model the questions in questions.json and checks each answer: npm run ask:eval --workspace hosted
// It needs ANTHROPIC_API_KEY and a built website, and costs a few cents. Run it after changing the prompt, the model
// or how pages are found.
import Anthropic from '@anthropic-ai/sdk';
import { createAnswerer } from './answer';
import { loadSitePages } from './pages';
import questions from './questions.json';

const pages = loadSitePages(process.argv[2] ?? '../website/dist');
const names = new Set(pages.map((page) => page.name));
const addresses = new Set(pages.map((page) => page.url));
const unknown = questions.flatMap((item) => item.pages).filter((name) => !names.has(name));
if (unknown.length) throw new Error(`questions.json names pages the site doesn't have: ${unknown.join(', ')}`);
if (process.argv.includes('--pages-only')) {
  console.log(`${questions.length} questions, and every page they name is on the site.`);
  process.exit();
}

const answer = createAnswerer(new Anthropic(), pages);
let failed = 0;
let costUsd = 0;
for (const { question, pages: wanted } of questions) {
  const started = Date.now();
  let held = '';
  const got = await answer({ question }, () => {}, { onHeldBack: (said) => (held = said) });
  costUsd += got.costUsd;
  const links = [...got.text.matchAll(/\]\((https?:[^)\s]+)\)/g)].map((match) => match[1]!);
  const problems = [
    ...links.filter((link) => !addresses.has(link.replace(/#.*$/, ''))).map((link) => `links to ${link}, which isn't a page`),
    ...(wanted.length
      ? [
          ...(got.answered ? [] : ['says the docs do not cover it']),
          ...(links.some((link) => wanted.some((name) => link.endsWith(`/${name}/`))) ? [] : [`links none of ${wanted.join(', ')}`]),
        ]
      : got.answered ? ['answers something the docs do not cover'] : []),
  ];
  if (problems.length) failed += 1;
  console.log(`${problems.length ? 'FAIL' : 'pass'}  ${question}  (${got.lookups} lookups, ${((Date.now() - started) / 1000).toFixed(1)}s, $${got.costUsd.toFixed(5)})`);
  if (problems.length) console.log(`      ${[...problems, ...(got.rejected ? [`held back: ${got.rejected}`] : [])].join('; ')}\n      ${got.text.replace(/\s+/g, ' ').slice(0, 300)}`);
  if (held) console.log(`      The model wrote: ${held.replace(/\s+/g, ' ').slice(0, 600)}`);
}
console.log(`\n${questions.length - failed} of ${questions.length} passed. It cost $${costUsd.toFixed(4)}.`);
process.exitCode = failed ? 1 : 0;
