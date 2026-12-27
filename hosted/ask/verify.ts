// Checks an answer against the pages that were read for it, before anyone sees it. A model can ignore its instructions, so
// they are not enough on their own. The answer is read with the parser the website draws it with, and its code with a
// JavaScript parser. This can tell that every link leads to a page that was read, that every Hooklink name, option and
// prop is on one, and that the words are about what the pages are about. It can't tell whether a sentence is true: the
// 20 questions in eval.ts are for that.
import { parseAnswer, type Inline } from '../../website/src/askMarkdown';
import { namesInCode } from './code';
import { commandsAreKnown } from './commands';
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
/** An address in a sentence, with or without its protocol. After //, a host: a name with a dot, a number or `[::1]`. */
const BARE = /\b(?:https?|javascript|data):[^\s)<>\]"'`]+|(?<!\S)\/\/(?=[\p{L}\p{N}_%-]+\.[\p{L}\p{N}]|\[|\d{4,}|0x[\da-f])(?:\[[^\]\s]*\])?[^\s)<>\]"'`]*/giu;
/** An address in code. One that starts with // takes the protocol of the page it is on. */
const ADDRESS = /(?<![\w.-])(?:(?:https?|wss?|ftp):\/\/|(?<=["'`])javascript:)[^\s<>"'`)\]]+|(?<=["'`(=])\/\/(?=[\p{L}\p{N}_%[])(?:\[[^\]\s"'`]*\])?[^\s<>"'`)\]]*/giu;
/** Hosts that are there to stand for the visitor's own. */
const STANDS_IN = /^(?:[\w-]+\.)?(?:example\.(?:com|org)|localhost)$/;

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

/** A string as far as an address in it goes: `\/` and `\u002f` are slashes, and a browser reads backslashes as slashes. */
const asRead = (string: string) =>
  string
    .replace(/\\(?:\/|x2f|u002f|u\{0*2f\})/gi, '/')
    .replace(/^(.)\s+(?=[\\/]{2})/, '$1')
    // A browser drops a tab or a new line from an address.
    .replace(/(?<=[\\/])(?:\\[tnr])+(?=[\\/])/g, '')
    .replace(/^(.)[\\/]{2,}(?=[^\\/\s"'`]*\.|\[|\d{4,}|0x[\da-f])/i, '$1//')
    .replace(/\b((?:https?|wss?|ftp):)[\\/]*\\[\\/]*/gi, '$1//');
/** The addresses in code, or in a sentence, as they are written. */
const addressesIn = (text: string) => [...text.replace(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g, asRead).matchAll(ADDRESS)].map(([address]) => address);

/** Where an address really leads, as a browser reads it. Null if it can't be read, or it names someone to sign in as. */
function leadsTo(address: string): URL | null {
  try {
    const url = new URL(address.replace(/[.,;:!?]+$/, ''), 'https://relative.invalid');
    url.hash = '';
    return url.username || url.password ? null : url;
  } catch {
    return null;
  }
}

/** An example's own address. A port may be a placeholder: `http://localhost:${port}`. */
function standsIn(address: string): boolean {
  const url = leadsTo(address.replace(/^([a-z]*:?\/\/[^/?#@]*?):(?:\$\{[^}]*\}|[A-Z_]+)(?=[/?#]|$)/i, '$1'));
  return !!url && /^(?:https?|wss?):$/.test(url.protocol) && STANDS_IN.test(url.hostname);
}

/** The pages an answer links to, as the website would draw them. */
export const linksIn = (text: string) => partsOf(text).links;

// ---- Names ----

const NOUN = '(?:option|prop|propert(?:y|ie)|param(?:eter)?|argument|method|flag|setting|attribute|hook)s?';
/** The words around a name that say it is part of Hooklink. */
const CLAIM_AFTER = new RegExp(`^\\s*(?:(?:[a-z]+\\s+)?${NOUN}\\b|,?\\s*(?:as|is|being)\\s+(?:an?|the|its|your|one of the)\\s+(?:[a-z]+\\s+)?(?:option|prop|method|flag|setting|attribute|hook)s?\\b)`, 'i');
const CLAIM_BEFORE = new RegExp(`\\b${NOUN}\\s*[:,(]?\\s*(?:(?:is|are|called|named|like|such as|for example)\\s+)?(?:the\\s+)?$`, 'i');
/** The words before a name that say it is the visitor's own. */
const OWN_BEFORE = /\b(?:your(?:\s+own)?(?:\s+[a-z]+){0,2}|as|into|called|named|variable|state|value)\s+$/i;
/** The words after a name that say the same: "`query` as your input", "`query` is what was typed". */
const OWN_AFTER = /^\s*,?\s*(?:(?:as|is|being|holds|for)\s+)?(?:your|the visitor[’']s)\s+(?:own\s+)?[a-z]+|^\s+(?:as|is|holds)\s+(?:(?:an?|the)\s+)?(?:[a-z]+\s+)?(?:inputs?|values?|variables?|state|text|query|term|data|argument|what)\b/i;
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
    return own.has(name);
  };
  const mentions = sentences.flatMap((text) =>
    [...text.matchAll(new RegExp(`⟦(\\d+)⟧|${NAME.source}`, 'g'))].map((match) => ({
      name: match[1] === undefined ? match[0] : simple[Number(match[1])],
      before: text.slice(0, match.index),
      after: text.slice(match.index + match[0].length),
    })));
  // First what is introduced as the visitor's own, because a name may be used before the words that introduce it.
  for (const { name, before, after } of mentions) if (name && (OWN_BEFORE.test(before) || OWN_AFTER.test(after))) own.add(name);
  return sentences.every(plain) && mentions.every(({ name, before, after }) => !name || mentioned(name, before, after));
}

// ---- Words ----

/** Words that explain things and say nothing about the subject. */
const FILLER = words('about above accept action actually after again also always amount another answer apart around automatically available avoid away back because been before behind being below best better between both bring call called can cannot case cause change changes check choose code come comes common component correct could currently default depend depends described different directly does doing done down each easy either else enough ensure even every everything exactly example existing expect explain extra find first follow following from full further general give given gives goes good handle handles happen happens have help helps here hook hooks hooklink however include includes including inside instead into itself just keep keeps kind know large last later least less like likely line list little long longer look looks made main make makes many match mean means might more most much must name need needed needs never next normal nothing often once only optional other otherwise over package page pages part pass passes place plain please point possible provide provides quick rather react ready really reason recommended related relevant require required result results returns right running same save second section see seen separate several should show shows similar simple simply since single small some something sometimes soon specific start starts still stop such sure take takes than that their them then there therefore these they thing things this those three through time together turn under unless until used useful uses using usually value values very want wants well were what whatever when where whether which while whole will with within without work works would wrap write your yourself the and for are but not you all any can has had its may now off our out own per set see too two one use via was way who why yet let get got did due how put run her his she him ago few new old top both also onto upon fast faster slow slower long longer short shorter small smaller big bigger large larger early earlier late newest latest oldest fewer wait waits begin begins begun restart anywhere everywhere someone somebody anyone everyone nobody people person user users visitor attach attached flip flips moment while seconds second minute minutes millisecond milliseconds build building built');
/** Enough of a word to match "debounced" with "debounce" and "typing" with "types". */
const stem = (word: string) => word.replace(/(?:ations?|ings?|ities|ity|ments?|ies|ied|ers?|ed|es|ly|s|e|y)$/, '').slice(0, 7);
/** The words of a text, cut to their stems. */
export const vocabularyOf = (text: string) => new Set((text.toLowerCase().match(/\p{L}{2,}/gu) ?? []).map(stem));
/** The words of a sentence that carry its meaning, in any language. Names are left out: they are checked as names. */
const subject = (text: string) =>
  [...new Set((text.replace(new RegExp(NAME.source, 'g'), ' ').toLowerCase().match(/[\p{L}\p{M}]+/gu) ?? []).filter((word) => (/^[a-z]+$/.test(word) ? word.length > 2 && !FILLER.has(word) : true)))];

/** What a page calls a part of Hooklink when it isn't written as code: "the turbo option". */
const PART = '(?:options?|props?|propert(?:y|ies)|param(?:eter)?s?|arguments?|methods?|flags?|settings?|attributes?|modes?|features?|hooks?|components?|plugins?|helpers?)';
/** Words that say which kind of part, and don't name one. */
const KIND = words('config configuration callback boolean string number numeric array object function async custom react browser css html first second third last fourth next previous new own single only two three four extra additional built advanced basic main key following same');
const GIVES = '(?:enabl(?:e|es|ing)|disabl(?:e|es|ing)|activat(?:e|es|ing)|toggl(?:e|es|ing)|turn(?:s|ing)? (?:on|off)|switch(?:es|ing)? (?:on|off)|set(?:s|ting)?|pass(?:es|ing)?|add(?:s|ing)?|us(?:e|es|ing)|support(?:s|ing)?|accept(?:s|ing)?|expos(?:e|es|ing)|offer(?:s|ing)?|tak(?:e|es|ing)|with|(?:has|have)(?!\\s+(?:[a-z]+ed|been|to)\\b))';
/** Where a word names a part. It has to be on a page that was read. */
const NAMED = [
  new RegExp(`\\b([a-z][a-z-]+)\\s+${PART}\\b`, 'gi'),
  new RegExp(`\\b${PART}\\s*(?:(?:called|named|is|are)\\s+|[:(]\\s*)["“']?([a-z][a-z-]+)`, 'gi'),
];
/** Where a word may name a part: "enable turbo", "turbo: on". It has to be a word of the docs. */
const GIVEN = [
  new RegExp(`\\b${GIVES}\\s+(?:(?:an?|the|its|to|both|some)\\s+)?["“']?([a-z][a-z-]+)`, 'gi'),
  /^\s*["“']?([a-z][a-z-]+)["”']?\s*(?::|=|–|—| - )/gi,
  /\b([a-z][a-z-]+)\s*[:=]\s*(?:true|false|\d)/gi,
];
/** What any page about React may say. These words are not strange, but they don't show that a sentence is about a page. */
const GENERAL = vocabularyOf('app argument box browser button click component data delay event field file focus form function input keyboard key list menu message number object option page parent prop render request response screen search server setting state string style text timer type typing url variable window');
/** Blocks that hold words and not code. */
const PROSE = /^(?:te?xt|plain|md|markdown)$/;
/** What the words of an answer are held against: the pages that were read, and all of the docs. */
interface Vocabulary {
  read: ReadonlySet<string>;
  docs: ReadonlySet<string>;
}

/**
 * Whether each option, prop or feature that a sentence says Hooklink has, in plain words and not as code, is a word of the
 * pages. It goes by where a word stands, so it needs no list of made-up names.
 */
function claimsAreKnown({ sentences }: ReturnType<typeof partsOf>, { read, docs }: Vocabulary): boolean {
  const all = (claims: readonly RegExp[], vocabulary: ReadonlySet<string>) =>
    sentences.every((text) => claims.every((claim) => [...text.matchAll(claim)].every(([, word]) =>
      word!.toLowerCase().split('-').every((part) => part.length < 3 || FILLER.has(part) || KIND.has(part) || vocabulary.has(stem(part))))));
  return all(NAMED, read) && all(GIVEN, docs);
}

/**
 * Whether each sentence is about something the pages are about. A recipe with a link to a hook under it is not, however
 * short its sentences, and whatever language they are in. Two things are asked of a sentence: that enough of it is words of
 * the pages that were read, and that no more than a third of it is words the docs never use. A word in another script is
 * one of those, so an answer in another language is held back: it can't be checked against English pages.
 */
function isOnTopic({ spans, blocks, sentences }: ReturnType<typeof partsOf>, seen: string, { read, docs }: Vocabulary): boolean {
  const comment = /\/\*[\s\S]*?\*\/|(?<![:\w])\/\/.*$/gm;
  const own = new Set([...blocks.filter(({ lang }) => !PROSE.test(lang)).map(({ text }) => text.replace(comment, '')), ...spans.filter((span) => !/\s/.test(span.trim()))].flatMap((text) => `${text} ${text.replace(/([a-z])([A-Z])/g, '$1 $2')}`.match(/[A-Za-z]{3,}/g) ?? []).map((word) => stem(word.toLowerCase())));
  const isIn = (vocabulary: ReadonlySet<string>) => (word: string) => vocabulary.has(stem(word)) || own.has(stem(word));
  // Words are words in a comment, in a block of plain text and between backticks too.
  const prose = [
    // A piece of code that is on the page is one of its names.
    ...sentences.map((text) => text.replace(/⟦(\d+)⟧/g, (_, i: string) => (seen.includes(spans[Number(i)]!) && /[A-Z]/.test(spans[Number(i)]!) ? ` ${spans[Number(i)]!} ` : ' '))),
    ...blocks.flatMap(({ lang, text }) => (PROSE.test(lang) ? [text] : (text.match(comment) ?? []))),
    ...spans.filter((span) => /\s/.test(span.trim()) && !seen.includes(span) && !/[(){}[\]=<>;]|^(?:npm|npx|pnpm|yarn|claude|git|node) /.test(span)),
  ].flatMap((text) => text.replace(BARE, ' ').split(/(?<=[.!?:;])\s+|[。！？；\n]/));
  const every = prose.every((sentence) => {
    const about = subject(sentence);
    // A name has been checked to be on the pages, so it counts for the sentence it is in.
    const named = NAME.test(sentence) ? 1 : 0;
    NAME.lastIndex = 0;
    const found = about.filter(isIn(read)).length + named;
    const strange = about.filter((word) => !isIn(docs)(word)).length;
    return (strange === 0 || strange * 3 <= about.length) && (about.length < 2 || (found > 0 && (about.length < 4 || found / (about.length + named) >= 0.4)));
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
 * `docs` holds the words of all the pages, for an answer to put things in.
 */
export function whatIsWrong(text: string, read: readonly SitePage[], seen: string, exists: (name: string) => boolean, docs: ReadonlySet<string> = new Set()): Rejection | null {
  if (!text.trim()) return 'empty';
  if (!read.length) return 'no lookup';
  const parts = partsOf(text);
  const isRead = (url: string) => read.some((page) => page.url === url.replace(/#.*$/, ''));
  if (!parts.links.every(isRead)) return 'bad link';
  // An address that is not a link is still an address someone may follow. One the page itself gives is fine.
  const documented = new Set(addressesIn(seen).flatMap((address) => leadsTo(address)?.href ?? []));
  const site = new URL(read[0]!.url).origin;
  const allowed = (address: string) => {
    const url = leadsTo(address);
    return !!url && (isRead(url.href) || (url.protocol === 'https:' && url.origin !== site && documented.has(url.href)));
  };
  const bare = [...parts.sentences, ...parts.spans].flatMap((words) => [...(words.match(BARE) ?? []), ...addressesIn(words)]);
  if (!bare.every(allowed)) return 'bad link';
  // In code as well. An example may use an address that is there to stand for the visitor's own.
  const inCode = parts.blocks.flatMap(({ text }) => addressesIn(text));
  if (!inCode.every((address) => allowed(address) || standsIn(address))) return 'bad link';
  if (!parts.links.length) return 'no link';
  const ofPages = vocabularyOf(seen);
  const vocabulary = { read: ofPages, docs: new Set([...docs, ...ofPages, ...GENERAL]) };
  if (!namesAreKnown(parts, seen, exists) || !commandsAreKnown(parts, seen)) return 'unknown name';
  if (!isOnTopic(parts, seen, vocabulary)) return 'off topic';
  return claimsAreKnown(parts, vocabulary) ? null : 'unknown name';
}
