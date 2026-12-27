// Checks an answer against the pages that were read for it, before anyone sees it. A model can ignore its instructions, so
// they are not enough on their own. This can tell that a page was read, that a link leads to it and that a name is on it.
// It can't tell whether a sentence is true: the 20 questions in eval.ts are for that.
import type { SitePage } from './pages';

/** Why an answer was held back. The log keeps it, to show what the model gets wrong. */
export type Rejection = 'no lookup' | 'no link' | 'bad link' | 'unknown name' | 'empty';

const LINK = /\[[^\]\n]*\]\(\s*<?([^)\s>]+)>?[^)\n]*\)/g;
const BARE = /\bhttps?:\/\/[^\s)<>\]"'`]+/g;
/** React's own hooks, which a Hooklink page need not mention. */
const REACT = new Set(['useActionState', 'useCallback', 'useContext', 'useDebugValue', 'useDeferredValue', 'useEffect', 'useEffectEvent', 'useFormStatus', 'useId', 'useImperativeHandle', 'useInsertionEffect', 'useLayoutEffect', 'useMemo', 'useOptimistic', 'useReducer', 'useRef', 'useState', 'useSyncExternalStore', 'useTransition']);

/** Words of JavaScript that an answer may put in backticks. */
const JS = new Set(['true', 'false', 'null', 'undefined', 'string', 'number', 'boolean', 'async', 'await', 'import', 'export', 'onChange', 'onClick', 'onSubmit', 'className', 'window', 'document', 'localStorage', 'sessionStorage', 'npm', 'npx', 'JSON', 'Promise', 'React', 'TypeScript', 'JavaScript']);

const code = (text: string) => [...text.matchAll(/```[^\n]*\n([\s\S]*?)(?:```|$)/g)].map((match) => match[1]!).join('\n');
const outsideCode = (text: string) => text.replace(/```[^\n]*\n[\s\S]*?(?:```|$)/g, '');
/** A name as itself in a pattern, whatever is in it: the model wrote it. */
const literal = (name: string) => name.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
const has = (text: string, name: string) => new RegExp(`(?<![\\w$])${literal(name)}(?![\\w$])`).test(text);

/** The addresses an answer links to or names, outside its code. */
export const addressesIn = (text: string) => {
  const words = outsideCode(text);
  return [...new Set([...[...words.matchAll(LINK)].map((match) => match[1]!), ...(words.match(BARE) ?? []).map((url) => url.replace(/[.,;:!?]+$/, ''))])];
};

/** The names an answer says Hooklink has: hooks, what it imports from Hooklink, and single names in backticks. */
function claimedNames(text: string): string[] {
  const names = new Set<string>();
  const inCode = code(text);
  for (const [name] of text.matchAll(/\buse[A-Z]\w*/g)) names.add(name);
  for (const [, list, from] of text.matchAll(/import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g)) {
    if (!from!.startsWith('@koiwu/')) continue;
    names.add(from!);
    for (const one of list!.split(',')) {
      const name = one.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]!;
      if (name) names.add(name);
    }
  }
  for (const [name] of text.matchAll(/@koiwu\/[\w-]+/g)) names.add(name);
  // `delay` in a sentence is a claim about the API, unless the answer's own code calls something that.
  for (const [, name] of outsideCode(text).matchAll(/`<?\/?([A-Za-z_$][\w$]*)(?:\(\))?>?`/g)) if (!has(inCode, name!)) names.add(name!);
  // A hook the example itself defines or a name from React is not Hooklink's.
  return [...names].filter((name) => !REACT.has(name) && !JS.has(name) && !new RegExp(`\\b(?:function|const|let)\\s+${literal(name)}\\b`).test(inCode));
}

/**
 * What is wrong with an answer, or null. `read` holds each page the lookups returned, and `seen` the words they returned.
 * `exists` says whether the docs have a page by a name, so an answer may point to a hook it did not read about.
 */
export function whatIsWrong(text: string, read: readonly SitePage[], seen: string, exists: (name: string) => boolean): Rejection | null {
  if (!text.trim()) return 'empty';
  if (!read.length) return 'no lookup';
  const addresses = addressesIn(text);
  if (addresses.some((url) => !read.some((page) => page.url === url.replace(/#.*$/, '')))) return 'bad link';
  if (!addresses.length) return 'no link';
  if (claimedNames(text).some((name) => !has(seen, name) && !exists(name))) return 'unknown name';
  return null;
}
