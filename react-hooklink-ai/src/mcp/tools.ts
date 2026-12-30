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
  tool('find_hook', 'Find a hook or component', 'Which Hooklink hook or component does a job, with its example.', { job: 'What you need, such as "debounced search box".' }),
  tool('get_page', 'Read a docs page', 'Usage, examples and signatures, cheaper than reading node_modules.', { name: 'Page or export name, such as "useDebounce" or "recipes".' }),
  tool('get_signature', 'Read one signature', 'Exact props, options and return type of one export, without opening built files.', { name: 'Export name, such as "useForm" or "BarChart".' }),
  tool('search_docs', 'Search the docs', 'How to do something: the best matching sections of the installed docs.', { query: 'Words to find.' }),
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

// Pages end with their declarations, which get_signature serves. Left in, they swamp a search and triple a read.
const prose = (text: string) => {
  const at = text.indexOf('\n## Signatures\n');
  return at < 0 ? text : text.slice(0, at);
};

const summary = (page: Page) => {
  // Generated pages open with a comment on a line of its own, which is no part of what the page says.
  const lines = prose(page.text).split('\n').filter((line) => !line.startsWith('<!--'));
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
      const body = new Set(words(prose(page.text)));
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

// The declarations under "## Signatures" on a page, each from its first line to the next one's.
const DECLARATION = /^(?:declare )?(?:function|interface|type|class|const) ([A-Za-z_$][\w$]*)/gm;
function declarations(pages: Page[]): Map<string, { name: string; code: string; page: Page }> {
  const out = new Map<string, { name: string; code: string; page: Page }>();
  for (const page of pages) {
    const block = /^## Signatures$[\s\S]*?^```ts\n([\s\S]*?)^```$/m.exec(page.text)?.[1];
    if (!block) continue;
    const starts = [...block.matchAll(DECLARATION)];
    starts.forEach((match, i) => {
      const name = match[1]!;
      if (!out.has(name)) out.set(name, { name, code: block.slice(match.index, starts[i + 1]?.index).trimEnd(), page });
    });
  }
  return out;
}

// A hook and its return type can differ only by a capital (useX and UseX), so the exact name wins, then the function.
function lookUp(all: ReturnType<typeof declarations>, name: string) {
  const exact = all.get(name);
  if (exact) return exact;
  const same = [...all.values()].filter((d) => d.name.toLowerCase() === name.toLowerCase());
  return same.find((d) => /^(?:declare )?function /.test(d.code)) ?? same[0];
}

/** One export's declaration, with those of the types it names. */
function getSignature(pages: Page[], name: string): string | null {
  const all = declarations(pages);
  const found = lookUp(all, name.trim());
  if (!found) return null;
  const seen = new Set([found.name]);
  const codes = [found.code];
  let level = [found.code];
  for (let depth = 0; depth < 2; depth++) {
    const next: string[] = [];
    for (const word of level.flatMap((code) => code.replace(/\/\*[\s\S]*?\*\//g, '').match(/\b[A-Z]\w*\b/g) ?? [])) {
      const type = all.get(word);
      if (!type || seen.has(word)) continue;
      seen.add(word);
      next.push(type.code);
    }
    codes.push(...next);
    level = next;
  }
  return `<!-- ${found.page.package}@${found.page.version} ${found.page.path} -->\n\`\`\`ts\n${codes.join('\n\n')}\n\`\`\``;
}

function getPage(pages: Page[], name: string): string {
  const wanted = name.toLowerCase().replace(/\.md$/, '');
  let found = pages.filter((p) => p.name.toLowerCase() === wanted || p.path.toLowerCase() === `${wanted}.md` || p.path.toLowerCase() === `docs/${wanted}.md`);
  if (found.length === 0 && /^[a-z0-9]{1,64}$/.test(wanted)) {
    const other = Object.hasOwn(SHARED_PAGE, wanted) ? SHARED_PAGE[wanted]! : wanted;
    found = pages.filter((p) => loose(p.name) === other);
  }
  // an export that shares a page with others: the page that declares it
  const declared = found.length === 0 ? lookUp(declarations(pages), name.replace(/\.md$/i, '')) : undefined;
  if (declared) found = [declared.page];
  if (found.length === 0) return `There is no page "${name}". Pages: ${[...new Set(pages.map((p) => p.name))].join(', ')}.`;
  return found
    .map((p) => {
      const text = prose(p.text);
      return `<!-- ${p.package}@${p.version} ${p.path} -->\n${text}${text === p.text ? '' : '\nExact types: get_signature, or docs/spec.json.\n'}`;
    })
    .join('\n\n');
}

function searchDocs(pages: Page[], query: string): string {
  // The public server does this on one thread for anyone, so a long query is cut to its first few words.
  const asked = [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))].slice(0, MAX_TERMS);
  if (!asked.length) return 'Give a word to search for.';
  // "sortable" and "sorting" should both meet "sort".
  const terms = asked.map((word) => word.replace(/(?<=\w{3})(?:able|ation|ing|ed|es|s)$/, ''));
  // A page is read a section at a time, so that words on different lines of one topic still meet.
  const found: Array<{ page: Page; start: number; lines: string[]; held: number; score: number }> = [];
  for (const page of pages) {
    const lines = prose(page.text).split('\n');
    const starts = lines.flatMap((line, i) => (i === 0 || /^#{2,4} /.test(line) ? [i] : []));
    const name = page.name.toLowerCase();
    starts.forEach((start, k) => {
      const section = lines.slice(start, starts[k + 1]);
      const heading = section[0]!.toLowerCase();
      const body = section.join('\n').toLowerCase();
      let held = 0;
      let score = 0;
      for (const term of terms) {
        // a page named for the word, then a heading that holds it, then how often the section says it
        const worth = (name.includes(term) ? 6 : 0) + (heading.includes(term) ? 4 : 0) + (body.includes(term) ? Math.min(body.split(term).length - 1, 3) : 0);
        if (worth) held++;
        score += worth;
      }
      if (held) found.push({ page, start, lines: section, held, score });
    });
  }
  if (!found.length) return 'Nothing holds any of those words.';
  const rank = (section: (typeof found)[number]) => section.score + section.held * 6;
  found.sort((a, b) => rank(b) - rank(a));
  // no more than five, and none far behind the first
  const best = found.filter((section) => rank(section) >= rank(found[0]!) / 2).slice(0, 5);
  const out: string[] = [];
  for (const { page, start, lines } of best) {
    const at = (i: number) => `${page.package}/${page.path}:${start + i + 1}: ${lines[i]!.trim().slice(0, 200)}`;
    const matching = lines.flatMap((line, i) => (i > 0 && terms.some((term) => line.toLowerCase().includes(term)) ? [i] : []));
    out.push(at(0), ...matching.slice(0, 5).map(at));
  }
  const note = best.every((section) => section.held < terms.length) ? 'No section holds every word. Closest:\n' : '';
  return `${note}${out.join('\n')}`;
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
  if (name === 'get_signature') {
    const text = getSignature(pages, value);
    return text === null ? { text: `No signature for "${value}". Try search_docs.`, isError: true } : { text };
  }
  return { text: searchDocs(pages, value) };
}
