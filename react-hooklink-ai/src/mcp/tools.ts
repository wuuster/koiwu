import { checkSnippet, STYLESHEETS } from './check';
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
  tool('get_page', 'Read a docs page', 'Usage and examples for a topic or export, cheaper than reading node_modules.', { name: 'Page or export name, such as "useDebounce" or "recipes".' }),
  tool('get_signature', 'Read one signature', 'Exact props, options and return type of one export, without opening built files.', { name: 'Export name, such as "useForm" or "BarChart".' }),
  tool('search_docs', 'Search the docs', 'How to do something: the best matching sections of the installed docs.', { query: 'Words to find.' }),
  tool('check_snippet', 'Check code for known mistakes', 'Check code that uses Hooklink for known traps.', { code: 'The code.' }),
];

const STOP = new Set(['a', 'an', 'and', 'the', 'to', 'of', 'for', 'in', 'on', 'with', 'that', 'is', 'it', 'use', 'when', 'my', 'i', 'need', 'how', 'do', 'hook', 'component', 'react']);
// "debounced" and "useDebounce" should meet: words are split at capitals and cut to a stem.
const words = (text: string) =>
  text
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) => w.replace(/(?:ing|ed|es|s|e)$/, '') || w);

// What people call a page's job where its name and first lines don't say it. Only find_hook reads these.
const ALSO: Record<string, string> = {
  'numbers-and-money': 'currency amount price input',
  'progress-loading-steps-and-pages': 'spinner pagination placeholder stepper',
  charts: 'graph plot dashboard visualize',
  combobox: 'autocomplete typeahead dropdown suggestions',
  dates: 'date picker calendar',
  filedrop: 'upload drag drop attachment',
  stateswitch: 'segmented control three way toggle',
  table: 'grid spreadsheet rows columns sort filter',
  useAsync: 'fetch request api loading',
  useAutoSave: 'draft autosave automatically',
  useClickOutside: 'close dismiss dropdown popover menu',
  useDirtyState: 'unsaved changes',
  useElementSize: 'measure resize observer',
  useFieldArray: 'repeating rows line items add remove',
  useIdle: 'inactivity inactive logout',
  useIntersectionObserver: 'lazy infinite scroll visible viewport',
  useInterval: 'poll polling timer countdown',
  useKeyStroke: 'keyboard shortcut hotkey keypress',
  useLocalStorage: 'remember persist preference reload',
  useMediaQuery: 'responsive breakpoint mobile dark mode',
  useMultiStepForm: 'wizard stepper',
  useOnlineStatus: 'offline network connection',
  useURLState: 'url query string search params shareable link address bar',
  useWindowSize: 'viewport resize responsive',
};

const isExport = (page: Page) => /\/(hooks|components)\//.test(page.path) || /^use[A-Z]/.test(page.name) || /^[A-Z][a-z]+[A-Z]/.test(page.name);

/** One line for each export and type. get_signature serves it, so a search and a search for a hook leave it out. */
const API = 'docs/api.md';
const POINTER = /^Every prop and return value: \[api\.md\]\([^)]*\)\./m;

/** A page without the signatures that releases from before api.md ended it with. get_signature serves those. */
const unsigned = (text: string) => {
  const at = text.indexOf('\n## Signatures\n');
  return at < 0 ? text : text.slice(0, at + 1);
};

// What a page says, without the generator's comment and the pointer to api.md, at the same line numbers.
const prose = (page: Page) => unsigned(page.text).split('\n').map((line) => (line.startsWith('<!--') || POINTER.test(line) ? '' : line));

const summary = (page: Page) => {
  const body = prose(page).join('\n').replace(/^# .+$/m, '').trim();
  const intro = body.split(/\n\n/)[0] ?? '';
  const example = /```(?:tsx?|jsx?)\n[\s\S]*?```/.exec(body)?.[0] ?? '';
  return `## ${page.title} (${page.package}@${page.version}, ${page.path})\n\n${intro}${example ? `\n\n${example}` : ''}`;
};

/** The most words of a request that are searched for. */
const MAX_TERMS = 20;

function findHook(pages: Page[], job: string): string {
  const spec = specExport(pages, job.trim());
  if (spec) {
    const { entry, page } = spec;
    const guide = pages.find((p) => p.package === page.package && p.path === entry.docs);
    const line = lookUp(readApi(pages), entry.name).map((d) => d.code).join('\n');
    const blocks = guide && prose(guide).join('\n').match(/```(?:tsx?|jsx?)\n[\s\S]*?```/g);
    const example = blocks?.find((block) => block.length <= 900 && block.match(/\w+/g)?.includes(entry.name));
    if (guide || line) return [
      '## ' + entry.name + ' (' + (guide ? guide.package + '/' + guide.path : page.package) + ')',
      line || entry.signature,
      example,
    ].filter(Boolean).join('\n\n');
    const signature = getSignature(pages, entry.name);
    if (signature) return signature;
  }
  const want = [...new Set(words(job))].slice(0, MAX_TERMS);
  const scored = pages
    .filter((page) => page.name !== 'AGENTS' && page.name !== 'index' && page.path !== API)
    .map((page) => {
      const name = new Set(words(`${page.name} ${Object.hasOwn(ALSO, page.name) ? ALSO[page.name] : ''}`));
      const intro = new Set(words(summary(page).slice(0, 600)));
      const body = new Set(words(prose(page).join('\n')));
      let score = 0;
      for (const w of want) score += name.has(w) ? 6 : intro.has(w) ? 3 : body.has(w) ? 1 : 0;
      return { page, score: isExport(page) ? score * 1.5 : score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.page.path.localeCompare(b.page.path))
    .slice(0, 3);
  if (!scored.length) {
    const near = closest(specNames(pages), job);
    return near ? 'Nothing matches. Closest: ' + near + '.' : 'Nothing matches. Try search_docs with other words.';
  }
  // the props of the best one come with it, so that the call most likely to follow is often not needed
  const lines = lookUp(readApi(pages), scored[0]!.page.name).map((d) => d.code);
  const first = scored[0]!.page;
  const more = scored.slice(1).map(({ page }) => page.package + '/' + page.path);
  return [summary(first), lines.length ? '```ts\n' + lines.join('\n') + '\n```' : '',
    more.length ? 'Also: ' + more.join(', ') : ''].filter(Boolean).join('\n\n');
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

interface Declared {
  name: string;
  /** The line as written, and with the props its family of components shares put back. */
  own: string;
  code: string;
  page: Page;
  /** The entry it is imported from. A type listed only because a line names it has none. */
  from?: string;
}

interface Api {
  exports: Declared[];
  types: Declared[];
  /** The types of the props that a family of components shares. */
  common: Set<string>;
}

function readApi(pages: Page[]): Api {
  const api: Api = { exports: [], types: [], common: new Set() };
  for (const page of pages.filter((p) => p.path === API)) {
    const shared = new Map([...page.text.matchAll(/^- Every \[(\w+)\] takes: `([^`]+)`/gm)].map((m) => [m[1]!, m[2]!]));
    for (const list of shared.values()) for (const word of typeNames(list)) api.common.add(word);
    let from: string | undefined;
    let code = false;
    for (const line of page.text.split('\n')) {
      if (line.startsWith('```')) code = !code;
      else if (!code && line.startsWith('## ')) from = line.startsWith('## @') ? line.slice(3) : undefined;
      else if (code) {
        const name = /^(?:<|class )?([A-Za-z_$][\w$]*)/.exec(line)?.[1];
        if (!name) continue;
        const whole = line.replace(/^(<\w+) \[([\w ]+)\]/, (all, tag: string, families: string) => {
          const props = families.split(' ').flatMap((family) => shared.get(family) ?? []);
          return props.length ? `${tag} ${props.join('; ')};` : all;
        });
        (from ? api.exports : api.types).push({ name, own: line, code: whole, page, ...(from ? { from } : {}) });
      }
    }
  }
  return api;
}

// A hook and its return type can differ only by a capital (useX and UseX), so the exact name wins, then the export.
function lookUp(api: Api, name: string): Declared[] {
  for (const same of [(other: string) => other === name, (other: string) => other.toLowerCase() === name.toLowerCase()]) {
    for (const list of [api.exports, api.types]) {
      const first = list.find((d) => same(d.name));
      // several lines: overloads. The same line from two packages is one answer.
      if (first) return [...new Map(list.filter((d) => d.name === first.name).map((d) => [d.code, d])).values()];
    }
  }
  return [];
}

function specExport(pages: Page[], name: string) {
  for (const same of [(other: string) => other === name, (other: string) => other.toLowerCase() === name.toLowerCase()]) {
    for (const page of pages) {
      const entry = page.exports?.find((e) => same(e.name));
      if (entry) return { entry, page };
    }
  }
  return undefined;
}

// comments go first, since one with an apostrophe in it would otherwise read as the start of a string
const typeNames = (code: string): string[] => code.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').replace(/'[^'\n]*'/g, '').match(/\b[A-Z]\w*\b/g) ?? [];

/** The types these declarations name, and those the types name, each written once. */
function named(declarations: string[], find: (word: string) => string | undefined, seen: Set<string>): string[] {
  const types: string[] = [];
  let level = declarations;
  for (let depth = 0; depth < 2; depth++) {
    const next: string[] = [];
    for (const word of level.flatMap(typeNames)) {
      if (seen.has(word)) continue;
      const code = find(word);
      if (code === undefined) continue;
      seen.add(word);
      next.push(code);
    }
    types.push(...next);
    level = next;
  }
  return types;
}

/** One export's line, with every prop it takes, and the types it names. */
function getSignature(pages: Page[], asked: string): string | null {
  const name = asked.trim();
  const api = readApi(pages);
  let found = lookUp(api, name);
  // api.md only names a class: its members are in spec.json
  if (found[0]?.code.startsWith('class ')) found = [];
  const spec = found.length ? undefined : specExport(pages, name);
  // a component's props type is answered by the component, which lists what it inherits too
  if (!found.length && /Props$/i.test(name)) {
    found = lookUp(api, name.slice(0, -'Props'.length)).filter((d) => d.code.startsWith('<') && (!spec || d.page.package === spec.page.package));
  }
  const first = found[0];
  if (!first) {
    if (!spec?.entry.signature) return null;
    // a release from before api.md: the types its line names are in the same list, its own package's first
    const older = !pages.some((p) => p.path === API && p.package === spec.page.package);
    const listed = older ? [spec.page, ...pages].flatMap((p) => p.exports?.filter((e) => e.kind === 'type') ?? []) : [];
    const codes = [spec.entry.signature, ...named([spec.entry.signature], (word) => listed.find((e) => e.name === word)?.signature, new Set([spec.entry.name]))];
    return `<!-- ${spec.page.package}@${spec.page.version} docs/spec.json -->\n\`\`\`ts\n${codes.join('\n\n')}\n\`\`\``;
  }
  // those are named and not written out, however a component comes to list them: they are long, and each has its own
  const seen = new Set([...found.map((d) => d.name), ...(first.code.startsWith('<') ? api.common : [])]);
  const types = named(
    found.map((d) => d.own),
    (word) => (api.types.find((t) => t.name === word && t.page.package === first.page.package) ?? api.types.find((t) => t.name === word))?.code,
    seen,
  );
  const styles: string[] = STYLESHEETS
    .filter(([path, , , components]) => path === first.from && components.split(' ').includes(first.name))
    .map(([, sheet]) => sheet);
  if (styles.includes('@koiwu/react-hooklink-ui/table.css')) styles.unshift('@koiwu/react-hooklink-ui/forms.css');
  const guide = specExport(pages, first.name)?.entry.docs;
  const lines = [
    ...(first.from ? [`import { ${first.name} } from '${first.from}';`, ''] : []),
    ...styles.map((sheet) => "import '" + sheet + "';"),
    ...found.map((d) => d.code),
    ...(first.own.includes('[field]') ? ['// With form, supply name: Path<T>.'] : []),
    ...(guide ? ['// ' + first.page.package + '/' + guide] : []),
    ...(first.code.startsWith('<') && first.page.text.includes('All components also take `className`') ? ['// also takes className and classNames'] : []),
    ...(types.length ? ['', ...types] : []),
  ];
  return `<!-- ${first.page.package}@${first.page.version} ${API} -->\n\`\`\`ts\n${lines.join('\n')}\n\`\`\``;
}

// How many letters have to change to turn one name into the other.
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)));
    row = next;
  }
  return row[b.length]!;
}

const specNames = (pages: Page[]) => pages.flatMap((p) => p.exports?.map((e) => e.name) ?? []);

/** Up to three names near one that was not found, so a slip costs one more short call and not a list of everything. */
function closest(known: string[], wanted: string): string {
  const a = loose(wanted);
  // no real name is this long, and comparing one that is would only spend time
  if (a.length < 3 || a.length > 60) return '';
  const near = [...new Set(known)]
    .filter((name) => name !== 'api' && name !== 'index')
    .map((name) => ({ name, far: loose(name).includes(a) ? 0 : distance(a, loose(name)) }))
    .filter((x) => x.far <= Math.max(1, Math.floor(a.length / 4)))
    .sort((x, y) => x.far - y.far || x.name.length - y.name.length || x.name.localeCompare(y.name))
    .slice(0, 3);
  return near.map((x) => x.name).join(', ');
}

/** How each way in names the other lookups, in messages: the command line has no tools. */
const MCP = { signature: 'get_signature', find: 'find_hook or search_docs', search: 'search_docs' };
export const CLI = { signature: '`hooklink signature <name>`', find: '`hooklink search <words>`', search: '`hooklink search <words>`' };

function getPage(pages: Page[], name: string, calls: typeof MCP): string {
  // Resolve only names in the installed collection, never filesystem paths from requests.
  name = name.trim().replace(/\.md:\d+:?$/, '.md');
  const wanted = name.toLowerCase().replace(/\.md$/, '');
  const exact = specExport(pages, name.replace(/\.md$/i, ''));
  if (exact?.entry.name === name && exact.entry.kind === 'type') {
    const signature = getSignature(pages, name);
    if (signature) return signature;
  }
  let found = pages.filter((p) =>
    (p.package + '/' + p.path).toLowerCase() === wanted + '.md' ||
    p.name.toLowerCase() === wanted ||
    p.path.toLowerCase() === `${wanted}.md` ||
    p.path.toLowerCase() === `docs/${wanted}.md`,
  );
  if (found.length === 0 && /^[a-z0-9]{1,64}$/.test(wanted)) {
    const other = Object.hasOwn(SHARED_PAGE, wanted) ? SHARED_PAGE[wanted]! : wanted;
    found = pages.filter((p) => loose(p.name) === other);
  }
  // an export that shares a page with others: the one its package names for it
  if (found.length === 0) {
    if (exact?.entry.docs) found = pages.filter((p) => p.package === exact.page.package && p.path === exact.entry.docs);
  }
  if (found.length === 0) {
    // a type has no page: its declaration is the answer
    const declared = getSignature(pages, name);
    if (declared) return declared;
    const near = closest([...pages.map((p) => p.name), ...specNames(pages)], name);
    return `There is no page "${name}". ${near ? `Closest: ${near}.` : `Try ${calls.find}.`}`;
  }
  // every package has an api.md, and together they are some 12,000 tokens: one export at a time costs far less
  if (found.some((p) => p.path === API)) {
    return `docs/api.md lists every export of its package (${found.map((p) => p.package).join(', ')}). For one export, use ${calls.signature}.`;
  }
  return found
    .map((p) => {
      const text = unsigned(p.text);
      // an older release's page, with its signatures cut: say where they are
      const moved = text === p.text ? '' : `\nExact props and return values: ${calls.signature}.\n`;
      // a shared guide may never name the export asked for: its signature goes with it, so that one call answers
      const missing = exact && p.package === exact.page.package && p.path === exact.entry.docs && !p.text.includes(exact.entry.name);
      const signature = missing ? getSignature(pages, exact.entry.name) : null;
      return `<!-- ${p.package}@${p.version} ${p.path} -->\n${text.replace(POINTER, `Exact props and return values: ${calls.signature}, or docs/api.md.`)}${moved}${signature ? '\n' + signature : ''}`;
    })
    .join('\n\n');
}

function searchDocs(pages: Page[], query: string): string {
  // The public server does this on one thread for anyone, so a long query is cut to its first few words.
  const all = [...new Set(query.toLowerCase().split(/\s+/).filter(Boolean))].slice(0, MAX_TERMS);
  if (!all.length) return 'Give a word to search for.';
  // words such as "how" and "the" say nothing about which section is meant
  const telling = all.filter((word) => !STOP.has(word));
  const asked = telling.length ? telling : all;
  // "sortable" and "sorting" should both meet "sort".
  const terms = asked.map((word) => word.replace(/(?<=\w{3})(?:able|ation|ing|ed|es|s)$/, ''));
  // A page is read a section at a time, so that words on different lines of one topic still meet.
  const found: Array<{ page: Page; start: number; lines: string[]; held: number; score: number }> = [];
  for (const page of pages) {
    if (page.path === API) continue;
    const lines = prose(page);
    const starts = lines.flatMap((line, i) => (i === 0 || /^#{2,4} /.test(line) ? [i] : []));
    const name = page.name.toLowerCase();
    starts.forEach((start, k) => {
      const section = lines.slice(start, starts[k + 1]);
      // the first section of a page starts at lines that say nothing
      const top = Math.max(0, section.findIndex((line) => line.trim() !== ''));
      const heading = section[top]!.toLowerCase();
      const body = section.join('\n').toLowerCase();
      let held = 0;
      let score = 0;
      for (const term of terms) {
        // a page named for the word, then a heading that holds it, then how often the section says it
        const worth = (name.includes(term) ? 6 : 0) + (heading.includes(term) ? 4 : 0) + (body.includes(term) ? Math.min(body.split(term).length - 1, 3) : 0);
        if (worth) held++;
        score += worth;
      }
      if (held) found.push({ page, start: start + top, lines: section.slice(top), held, score });
    });
  }
  if (!found.length) {
    const near = all.length === 1 ? closest(specNames(pages), query) : '';
    return 'Nothing holds any of those words.' + (near ? ' Closest: ' + near + '.' : '');
  }
  const rank = (section: (typeof found)[number]) => section.score + section.held * 6;
  const exact = specExport(pages, query.trim());
  const direct = (page: Page) => exact?.page.package === page.package && exact.entry.docs === page.path;
  found.sort((a, b) => Number(direct(b.page)) - Number(direct(a.page)) || rank(b) - rank(a));
  // no more than five, and none far behind the first
  const best = found.filter((section) => rank(section) >= rank(found[0]!) / 2).slice(0, 5);
  // With no section that holds every word, the lines would mostly be noise: the nearest headings say where to look.
  const partial = best.every((section) => section.held < terms.length);
  const groups = new Map<Page, string[]>();
  for (const { page, start, lines } of partial ? best.slice(0, 3) : best) {
    const at = (i: number) => `${start + i + 1}: ${lines[i]!.trim().slice(0, 200)}`;
    const matching = partial ? [] : lines.flatMap((line, i) => (i > 0 && terms.some((term) => line.toLowerCase().includes(term)) ? [i] : []));
    const group = groups.get(page) ?? [];
    // For a multi-word query, prefer the matching passage over a generic page title.
    if (terms.length === 1 || !matching.length || !lines[0]!.startsWith('# ')) group.push(at(0));
    group.push(...matching.slice(0, 3).map(at));
    groups.set(page, group);
  }
  const out = [...groups].map(([page, lines]) => page.package + '/' + page.path + ':' + lines.slice(0, 5).join('\n  '));
  return `${partial ? 'No section holds every word. Closest:\n' : ''}${out.join('\n')}`;
}

/** Runs one tool against the docs installed under `root`. The files are read each time, so an upgrade shows at once. */
export function callTool(root: string, name: string, args: Record<string, unknown>, load: (root: string) => Page[] = loadPages, calls = MCP): { text: string; isError?: boolean } {
  const spec = TOOLS.find((t) => t.name === name);
  if (!spec) return { text: `There is no tool "${name}".`, isError: true };
  const key = spec.inputSchema.required[0]!;
  const value = args[key];
  if (typeof value !== 'string') return { text: `${name} needs "${key}" as text.`, isError: true };
  if (name === 'check_snippet') {
    const found = checkSnippet(value, load(root));
    return { text: found.length ? found.map((f) => `- ${f}`).join('\n') : 'None of the known traps is in this code.' };
  }
  const pages = load(root);
  if (!pages.length) return { text: 'No Hooklink package is installed here.', isError: true };
  if (name === 'find_hook') return { text: findHook(pages, value) };
  if (name === 'get_page') {
    const text = getPage(pages, value, calls);
    return { text, ...(text.startsWith('There is no page') ? { isError: true } : {}) };
  }
  if (name === 'get_signature') {
    const text = getSignature(pages, value);
    if (text !== null) return { text };
    // only names that have a signature, not the names of pages
    const near = closest([...readApi(pages).exports.map((d) => d.name), ...specNames(pages)], value);
    return { text: `No signature for "${value}". ${near ? `Closest: ${near}.` : `Try ${calls.search}.`}`, isError: true };
  }
  return { text: searchDocs(pages, value) };
}
