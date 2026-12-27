// Checks an answer against the pages that were read for it, before anyone sees it. A model can ignore its instructions, so
// they are not enough on their own. The answer is read with the parser the website draws it with, and its code with a
// JavaScript parser. This can tell that every link leads to a page that was read, that every Hooklink name, option and
// prop is on one, and that the words are about what the pages are about. It can't tell whether a sentence is true: the
// 20 questions in eval.ts are for that.
import { parseAnswer, type Inline } from '../../website/src/askMarkdown';
import { namesInCode } from './code';
import type { SitePage } from './pages';

/** Why an answer was held back. The log keeps it, to show what the model gets wrong. */
export type Rejection = 'no lookup' | 'no link' | 'bad link' | 'unknown name' | 'off topic' | 'empty';

const words = (list: string) => new Set(list.split(' '));
/** React's own names, which a Hooklink page need not mention. */
const REACT = words('useActionState useCallback useContext useDebugValue useDeferredValue useEffect useEffectEvent useFormStatus useId useImperativeHandle useInsertionEffect useLayoutEffect useMemo useOptimistic useReducer useRef useState useSyncExternalStore useTransition Fragment StrictMode Suspense Profiler React createRoot');
/** Names from the language, the browser and other well-known tools. */
const COMMON = new Set([
  ...Object.getOwnPropertyNames(globalThis),
  ...words('true false null undefined string number boolean object unknown any void never async await import export default const let return function class type interface window document navigator localStorage sessionStorage history location IndexedDB indexedDB ResizeObserver IntersectionObserver MutationObserver requestAnimationFrame onChange onClick onSubmit onBlur onFocus onKeyDown onInput className children key ref event props state value target currentTarget preventDefault npm npx pnpm yarn node vite zod TypeScript JavaScript GitHub GitLab ESLint VSCode NextJS NodeJS FormData HTMLElement HTMLInputElement ReactNode WebSocket EventSource StackBlitz CodeSandbox LinkedIn YouTube OpenAI ChatGPT DevTools'),
]);

const literal = (name: string) => name.replace(/[\\^$.*+?()[\]{}|/-]/g, '\\$&');
const has = (text: string, name: string) => new RegExp(`(?<![\\w$-])${literal(name)}(?![\\w$])`).test(text);
const BARE = /\b(?:https?|javascript|data):[^\s)<>\]"'`]+/gi;

/** An answer in parts: where it links, its words, and its code in and out of sentences. */
function partsOf(text: string) {
  const links: string[] = [];
  const spans: string[] = [];
  const blocks: Array<{ lang: string; text: string }> = [];
  const sentences: string[] = [];
  /** The words of a paragraph, with ⟦0⟧ in place of the first piece of code and so on. */
  const flat = (inline: readonly Inline[]): string =>
    inline.map((one) => {
      if (one.type === 'text') return one.text.replace(/[⟦⟧]/g, '');
      if (one.type === 'code') return `⟦${spans.push(one.text) - 1}⟧`;
      if (one.type === 'link') links.push(one.url);
      return flat(one.content);
    }).join('');
  for (const block of parseAnswer(text)) {
    if (block.type === 'code') blocks.push(block);
    else sentences.push(...(block.type === 'list' ? block.items : [block.content]).map(flat));
  }
  return { links, spans, blocks, sentences };
}

/** The pages an answer links to, as the website would draw them. */
export const linksIn = (text: string) => partsOf(text).links;

// ---- Names ----

const NOUN = '(?:option|prop|propert(?:y|ie)|param(?:eter)?|argument|method|flag|setting|attribute|hook)s?';
/** The words around a name that say it is part of Hooklink. */
const CLAIM_AFTER = new RegExp(`^\\s*(?:[a-z]+\\s+)?${NOUN}\\b`, 'i');
const CLAIM_BEFORE = new RegExp(`\\b${NOUN}\\s*[:,(]?\\s*(?:(?:is|are|called|named|like|such as|for example)\\s+)?(?:the\\s+)?$`, 'i');
/** The words before a name that say it is the visitor's own. */
const OWN_BEFORE = /\b(?:your(?:\s+own)?(?:\s+[a-z]+){0,2}|as|into|called|named|variable|state|value)\s+$/i;
const NAME = /\buse[A-Z]\w*|\b[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+\b|\b[a-z]+[a-z0-9]*(?:[A-Z][a-z0-9]*)+\b/g;
const SHELL = /^(?:sh|bash|shell|console|zsh|text|txt|plain|json|jsonc|css|html|yaml|yml|toml|md|markdown|diff|csv)$/;

/** Whether every name the answer takes for Hooklink's is on a page that was read. */
function namesAreKnown({ spans, blocks, sentences }: ReturnType<typeof partsOf>, seen: string, exists: (name: string) => boolean): boolean {
  const known = (name: string) => REACT.has(name) || COMMON.has(name) || has(seen, name);
  /** For a hook or component: another page of the docs may be pointed to, though it was not read. */
  const real = (name: string) => known(name) || exists(name);
  /** From the signature on the page: `options: FormOptions`, or a taken-apart object of props. */
  const takesOptions = (name: string) => new RegExp(`\\bfunction ${literal(name)}\\b[^(\\n]*\\(\\s*(?:options|opts|config|settings|props|\\{)`).test(seen);
  /** Packages, commands, flags and the stylesheet's variables are names too, wherever they stand. */
  const plain = (text: string) =>
    [...text.matchAll(/@koiwu\/[\w-]+|(?<![\w/-])hooklink-[a-z][\w-]*|--hl-[\w-]+/g)].every(([name]) => has(seen, name)) &&
    (!/\b(?:hooklink|koiwu)\b/.test(text) || [...text.matchAll(/(?<=\s)--[a-z][\w-]+/g)].every(([flag]) => /^--(?:save-dev|save|yes|global)$/.test(flag) || seen.includes(flag)));

  const own = new Set<string>();
  const check = (source: string) => {
    const names = namesInCode(source, takesOptions);
    if (!names) return null;
    names.own.forEach((name) => own.add(name));
    return [...names.api].every(real) && [...names.options].every(known);
  };
  const loose = (text: string) => [...text.matchAll(/\buse[A-Z]\w*|(?<=<)[A-Z]\w*/g)].every(([name]) => real(name));

  for (const { lang, text } of blocks) {
    if (!plain(text)) return false;
    if (SHELL.test(lang)) {
      if (!loose(text)) return false;
    } else if (!(check(text) ?? (!/^[jt]sx?$|script$/.test(lang) && loose(text)))) return false; // Code that can't be read can't be checked.
  }
  const simple: Array<string | null> = spans.map((span) => /^([A-Za-z_$][\w$]*)$/.exec(span.trim())?.[1] ?? null);
  for (const [i, span] of spans.entries()) {
    if (simple[i] !== null) continue;
    if (!plain(` ${span}`)) return false;
    if (seen.includes(span)) continue;
    // `retry: true` and `retry={3}` are an option and a prop.
    const setting = /^\{?\s*([A-Za-z_$][\w$]*)\s*(?::|=(?![=>]))/.exec(span)?.[1];
    if (setting && !/^(?:const|let|var)$/.test(setting) && !known(setting)) return false;
    // `form.reset()`: what is reached through a result is part of Hooklink, unless every object has it.
    if (/^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)+(?:\(.*\))?$/.test(span) && !span.split('(')[0]!.split('.').slice(1).every((name) => known(name) || name in Object.prototype || name in Array.prototype || name in String.prototype || /^(?:tsx?|jsx?|mjs|cjs|json|css|md|csv|html|com|org|dev|io)$/.test(name))) return false;
    if (/^<?\/?[A-Z]\w*\s*\/?>$/.test(span) ? !real(span.replace(/[^\w$]/g, '')) : !(check(span) ?? loose(span))) return false;
  }

  /** A name in a sentence. One the docs don't have has to be the visitor's own, and be introduced as that. */
  const mentioned = (name: string, before: string, after: string) => {
    if (/^use[A-Z]/.test(name) || /^[A-Z]/.test(name)) return real(name) || (/^[A-Z]/.test(name) && !/[a-z]/.test(name));
    if (real(name)) return true;
    if (CLAIM_AFTER.test(after) || CLAIM_BEFORE.test(before)) return false;
    if (OWN_BEFORE.test(before)) own.add(name);
    return own.has(name);
  };
  for (const text of sentences) {
    if (!plain(text)) return false;
    // In the order they come, so that a name counts from where it is introduced.
    for (const match of text.matchAll(new RegExp(`⟦(\\d+)⟧|${NAME.source}`, 'g'))) {
      const name = match[1] === undefined ? match[0] : simple[Number(match[1])];
      if (name && !mentioned(name, text.slice(0, match.index), text.slice(match.index + match[0].length))) return false;
    }
  }
  return true;
}

// ---- Topic ----

/** Words that explain things and say nothing about the subject. */
const FILLER = words('about above accept action actually after again also always amount another answer apart around automatically available avoid away back because been before behind being below best better between both bring call called can cannot case cause change changes check choose code come comes common component correct could currently default depend depends described different directly does doing done down each easy either else enough ensure even every everything exactly example existing expect explain extra find first follow following from full further general give given gives goes good handle handles happen happens have help helps here hook hooks hooklink however include includes including inside instead into itself just keep keeps kind know large last later least less like likely line list little long longer look looks made main make makes many match mean means might more most much must name need needed needs never next normal nothing often once only optional other otherwise over package page pages part pass passes place plain please point possible provide provides quick rather react ready really reason recommended related relevant require required result results returns right running same save second section see seen separate several should show shows similar simple simply since single small some something sometimes soon specific start starts still stop such sure take takes than that their them then there therefore these they thing things this those three through time together turn under unless until used useful uses using usually value values very want wants well were what whatever when where whether which while whole will with within without work works would wrap write your yourself');
/** Enough of a word to match "debounced" with "debounce" and "typing" with "types". */
const stem = (word: string) => word.replace(/(?:ations?|ings?|ities|ity|ments?|ies|ied|ers?|ed|es|ly|s|e|y)$/, '').slice(0, 7);
const subject = (text: string) => [...new Set((text.toLowerCase().match(/[a-z]{3,}/g) ?? []).filter((word) => word.length > 3 ? !FILLER.has(word) : /^(?:egg|oil|pan|cup)$/.test(word)).map(stem).filter((word) => word.length > 1))];

/** Whether each sentence is about something the pages are about. A recipe with a link to a hook under it is not. */
function isOnTopic({ blocks, sentences }: ReturnType<typeof partsOf>, seen: string): boolean {
  const vocabulary = new Set((seen.toLowerCase().match(/[a-z]{2,}/g) ?? []).map(stem));
  const own = new Set(blocks.flatMap(({ text }) => (text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').match(/[A-Za-z]{3,}/g) ?? []).map((word) => stem(word.toLowerCase()))));
  const prose = sentences.flatMap((text) => text.replace(/⟦\d+⟧/g, ' ').split(/(?<=[.!?:;])\s+|\n/));
  const every = prose.every((sentence) => {
    const about = subject(sentence);
    const found = about.filter((word) => vocabulary.has(word) || own.has(word)).length;
    return about.length < 2 || (found > 0 && (about.length < 4 || found / about.length >= 0.4));
  });
  /** Code whose names are nearly all on the page, such as a lint rule's right and wrong lines. */
  const fromPage = (text: string) => {
    const names = [...new Set(text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').match(/[A-Za-z_$][\w$]{2,}/g) ?? [])];
    return names.length > 0 && names.filter((name) => has(seen, name)).length / names.length >= 0.8;
  };
  // Code has to be about Hooklink as well: it names something of it, or its names are on the page.
  return every && blocks.every(({ text }) => /koiwu|hooklink|--hl-|data-hl/i.test(text) || fromPage(text) || [...text.matchAll(/\buse[A-Z]\w*|(?<=<)[A-Z]\w*/g)].some(([name]) => !REACT.has(name) && has(seen, name)));
}

/**
 * What is wrong with an answer, or null. `read` holds each page the lookups returned, and `seen` the words they returned.
 * `exists` says whether the docs have a page by a name, so an answer may point to a hook it did not read about.
 */
export function whatIsWrong(text: string, read: readonly SitePage[], seen: string, exists: (name: string) => boolean): Rejection | null {
  if (!text.trim()) return 'empty';
  if (!read.length) return 'no lookup';
  const parts = partsOf(text);
  const isRead = (url: string) => read.some((page) => page.url === url.replace(/#.*$/, ''));
  if (!parts.links.every(isRead)) return 'bad link';
  // An address that is not a link is still an address someone may follow. One the page itself gives is fine.
  const bare = [...parts.sentences, ...parts.spans].flatMap((words) => words.match(BARE) ?? []).map((url) => url.replace(/[.,;:!?]+$/, ''));
  if (!bare.every((url) => isRead(url) || (/^https:/i.test(url) && !url.startsWith(new URL(read[0]!.url).origin) && seen.includes(url)))) return 'bad link';
  if (!parts.links.length) return 'no link';
  if (!namesAreKnown(parts, seen, exists)) return 'unknown name';
  return isOnTopic(parts, seen) ? null : 'off topic';
}
