import { checkSnippet } from './check';
import { loadPages, type Page } from './docs';

export interface Tool {
  name: string;
  /** What a client shows people in place of the name. */
  title: string;
  description: string;
  /** Hints for the client, such as whether to ask the person before a call. Every tool here only reads Hooklink's docs. */
  annotations: { title: string; readOnlyHint: true; openWorldHint: false };
  inputSchema: { type: 'object'; properties: Record<string, { type: 'string'; description?: string }>; required: string[] };
}

const tool = (name: string, title: string, description: string, properties: Record<string, string>): Tool => ({
  name,
  title,
  description,
  // The title is here as well for clients of protocol versions before 2025-06-18, which have no field of its own for it.
  annotations: { title, readOnlyHint: true, openWorldHint: false },
  inputSchema: {
    type: 'object',
    properties: Object.fromEntries(Object.entries(properties).map(([key, about]) => [key, { type: 'string' as const, description: about }])),
    required: Object.keys(properties),
  },
});

// Few and short: every description is sent to the model on every turn.
export const TOOLS: Tool[] = [
  tool('find_hook', 'Find a hook or component', 'Find the Hooklink hook or component for a job.', { job: 'What you need, such as "debounced search box".' }),
  tool('get_page', 'Read a docs page', 'Read one Hooklink docs page.', { name: 'Page or export name, such as "useDebounce" or "recipes".' }),
  tool('search_docs', 'Search the docs', 'Lines of the installed Hooklink docs that hold every word of a query.', { query: 'Words to find.' }),
  tool('check_snippet', 'Check code for known mistakes', 'Check code that uses Hooklink for known traps.', { code: 'The code.' }),
];

const STOP = new Set(['a', 'an', 'and', 'the', 'to', 'of', 'for', 'in', 'on', 'with', 'that', 'is', 'it', 'use', 'when', 'my', 'i', 'need', 'how', 'do', 'hook', 'component', 'react']);
// "debounced" and "useDebounce" should meet: words are split at capitals and cut to a stem.
const words = (text: string) =>
  text
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => w.replace(/(?:ing|ed|es|s|e)$/, '') || w);

const isExport = (page: Page) => /\/(hooks|components)\//.test(page.path) || /^use[A-Z]/.test(page.name) || /^[A-Z][a-z]+[A-Z]/.test(page.name);

const summary = (page: Page) => {
  // Generated pages open with a comment on a line of its own, which is no part of what the page says.
  const lines = page.text.split('\n').filter((line) => !line.startsWith('<!--'));
  const body = lines.join('\n').replace(/^# .+$/m, '').trim();
  const intro = body.split(/\n\n/)[0] ?? '';
  const example = /```(?:tsx?|jsx?)\n[\s\S]*?```/.exec(body)?.[0] ?? '';
  return `## ${page.title} (${page.package}@${page.version}, ${page.path})\n\n${intro}${example ? `\n\n${example}` : ''}`;
};

/** The most words of a request that are searched for. */
const MAX_TERMS = 20;

function findHook(pages: Page[], job: string): string {
  const want = [...new Set(words(job))].slice(0, MAX_TERMS);
  const scored = pages
    .filter((page) => page.name !== 'AGENTS' && page.name !== 'index')
    .map((page) => {
      const name = new Set(words(page.name));
      const intro = new Set(words(summary(page).slice(0, 600)));
      const body = new Set(words(page.text));
      let score = 0;
      for (const w of want) score += name.has(w) ? 6 : intro.has(w) ? 3 : body.has(w) ? 1 : 0;
      return { page, score: isExport(page) ? score * 1.5 : score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.page.path.localeCompare(b.page.path))
    .slice(0, 3);
  return scored.length ? scored.map((x) => summary(x.page)).join('\n\n') : 'Nothing matches. Try search_docs with other words.';
}

// Exports of the AI package that share a page rather than having one of their own.
const SHARED_PAGE: Record<string, string> = {
  statusfromaisdk: 'fromaisdk',
  validatequery: 'usedataanswer',
  querytool: 'usedataanswer',
  describecolumnsformodel: 'usedataanswer',
  dataqueryerror: 'usedataanswer',
};

// `ToolCall` and the page `tool-call` are the same name.
const loose = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '');

function getPage(pages: Page[], name: string): string {
  const wanted = name.toLowerCase().replace(/\.md$/, '');
  let found = pages.filter((p) => p.name.toLowerCase() === wanted || p.path.toLowerCase() === `${wanted}.md` || p.path.toLowerCase() === `docs/${wanted}.md`);
  if (found.length === 0 && /^[a-z0-9]{1,64}$/.test(wanted)) {
    const other = Object.hasOwn(SHARED_PAGE, wanted) ? SHARED_PAGE[wanted]! : wanted;
    found = pages.filter((p) => loose(p.name) === other);
  }
  if (found.length === 0) return `There is no page "${name}". Pages: ${[...new Set(pages.map((p) => p.name))].join(', ')}.`;
  return found.map((p) => `<!-- ${p.package}@${p.version} ${p.path} -->\n${p.text}`).join('\n\n');
}

function searchDocs(pages: Page[], query: string): string {
  // The public server does this on one thread for anyone, so a long query is cut to its first few words.
  const terms = [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))].slice(0, MAX_TERMS);
  if (!terms.length) return 'Give a word to search for.';
  const lines: string[] = [];
  for (const page of pages) {
    for (const [i, line] of page.text.split('\n').entries()) {
      const low = line.toLowerCase();
      if (terms.every((t) => low.includes(t))) lines.push(`${page.package}/${page.path}:${i + 1}: ${line.trim().slice(0, 200)}`);
      if (lines.length === 30) return `${lines.join('\n')}\n(more lines match: narrow the query)`;
    }
  }
  return lines.length ? lines.join('\n') : 'No line holds all of those words.';
}

/** Runs one tool against the docs installed under `root`. The files are read each time, so an upgrade shows at once. */
export function callTool(root: string, name: string, args: Record<string, unknown>, load: (root: string) => Page[] = loadPages): { text: string; isError?: boolean } {
  const spec = TOOLS.find((t) => t.name === name);
  if (!spec) return { text: `There is no tool "${name}".`, isError: true };
  const key = spec.inputSchema.required[0]!;
  const value = args[key];
  if (typeof value !== 'string') return { text: `${name} needs "${key}" as text.`, isError: true };
  if (name === 'check_snippet') {
    const found = checkSnippet(value);
    return { text: found.length ? found.map((f) => `- ${f}`).join('\n') : 'None of the known traps is in this code.' };
  }
  const pages = load(root);
  if (!pages.length) return { text: 'No Hooklink package is installed here.', isError: true };
  if (name === 'find_hook') return { text: findHook(pages, value) };
  if (name === 'get_page') {
    const text = getPage(pages, value);
    return { text, ...(text.startsWith('There is no page') ? { isError: true } : {}) };
  }
  return { text: searchDocs(pages, value) };
}
