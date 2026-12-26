// A light reading of JavaScript, TypeScript and JSX for check_snippet, which reads text because a snippet may not
// parse. In one pass it tells code apart from strings, comments, regular expressions and JSX text, so that the
// rules look only at code. It is not a parser: what it can't tell apart, it reads as code. The public server runs it
// on whatever it is sent, so every step stays quick on any input.

export interface Token {
  /**
   * The token's text. A string's content is masked, as in `masked`. A JSX element starts with `<jsx` and ends with
   * `jsx>`, and a template's `${…}` is `${` and `}$`.
   */
  v: string;
  /** A new line came before it. */
  nl: boolean;
}

// The strings the rules read: a column's type and the values a development check compares against, the names of
// properties written as strings, and module names after `from` or `import`.
const VALUES = new Set(['decimal', 'production', 'development', 'test']);
const KEYS = new Set(['columns', 'type', 'scale']);
const MEMBERS = new Set(['sum', 'mean', 'enable', 'NODE_ENV', 'DEV', 'PROD', 'MODE']);
// Words after which a value can start, where a quote, `/` or `<` begins a string, a regular expression or JSX.
const BEFORE_A_VALUE = new Set(['as', 'await', 'case', 'default', 'delete', 'do', 'else', 'extends', 'from', 'import', 'in', 'instanceof', 'new', 'of', 'return', 'satisfies', 'throw', 'typeof', 'void', 'yield']);

const WORD = /[\p{ID_Start}$_][\p{ID_Continue}$]*/uy;
const WORD_END = /[\p{ID_Continue}$]/u;
const NUMBER = /\d[\w.]*/y;
const PUNCT = /===|!==|\*\*=|&&=|\|\|=|\?\?=|\.\.\.|=>|==|!=|&&|\|\||\?\?|\?\.(?!\d)|\+\+|--|\*\*|<=|>=|\+=|-=|\*=|\/=|%=|[^\s]/y;
const JSX_OPEN = /<(?:([A-Za-z_$][\w$.:-]{0,80})(?=[\s/>{])|>)/y;
const CLOSING_TAG = /<\/\s{0,20}([A-Za-z_$][\w$.:-]{0,80})?\s{0,20}>/g;
const SIMPLE_TEMPLATE = /`([^`\\$]{0,40})`/y;

type Mode = { kind: 'code'; inTemplate?: boolean } | { kind: 'tag'; name: string } | { kind: 'children' } | { kind: 'template' };

/**
 * The code's tokens, and the code with comments and JSX text blanked and the content of strings, templates and
 * regular expressions replaced by `_`, except where a rule needs it.
 */
export function readCode(code: string): { masked: string; tokens: Token[] } {
  const tokens: Token[] = [];
  const parts: string[] = [];
  let copied = 0;
  const replace = (from: number, to: number, text: string) => {
    parts.push(code.slice(copied, from), text);
    copied = to;
  };
  const blank = (from: number, to: number, fill: ' ' | '_') => replace(from, to, code.slice(from, to).replace(/[^\n]/g, fill));
  // Where each element is last closed: a `<name>` that is never closed, such as a type parameter, is not an element.
  const closed = new Map<string, number>();
  for (const m of code.matchAll(CLOSING_TAG)) closed.set(m[1] ?? '', m.index);
  const lastBacktick = code.lastIndexOf('`');
  // Where a quote is known to have no closing quote up to, so that each line is searched once.
  const unclosed = new Map<string, number>();

  const modes: Mode[] = [{ kind: 'code' }];
  let i = 0;
  let nl = false;
  const push = (v: string) => {
    tokens.push({ v, nl });
    nl = false;
  };
  const at = (pattern: RegExp) => {
    pattern.lastIndex = i;
    return pattern.exec(code)?.[0];
  };
  const valueCanStart = () => {
    const last = tokens.at(-1)?.v;
    if (last === undefined || BEFORE_A_VALUE.has(last)) return true;
    return !/^[\p{ID_Continue}$'"`/]/u.test(last) && !['jsx>', ')', ']', '}', '}$', '++', '--'].includes(last);
  };
  /** The index of the quote that closes the string at `from`, on the same line unless it is a JSX attribute. */
  const closing = (from: number, attribute: boolean) => {
    const quote = code[from]!;
    const key = `${quote}${attribute}`;
    if (from < (unclosed.get(key) ?? 0)) return -1;
    for (let j = from + 1; j < code.length; j++) {
      if (code[j] === quote) return j;
      if (!attribute && code[j] === '\\') j++;
      else if (!attribute && code[j] === '\n') {
        unclosed.set(key, j);
        return -1;
      }
    }
    unclosed.set(key, code.length);
    return -1;
  };
  const string = (from: number, end: number) => {
    const content = code.slice(from + 1, end);
    const previous = tokens.at(-1)?.v;
    let next = end + 1;
    while (code[next] === ' ' || code[next] === '\t') next++;
    const kept =
      VALUES.has(content) ||
      previous === 'from' ||
      previous === 'import' ||
      (previous === '(' && ['import', 'require'].includes(tokens.at(-2)?.v ?? '')) ||
      (code[next] === ':' && KEYS.has(content)) ||
      (previous === '[' && code[next] === ']' && MEMBERS.has(content));
    if (!kept) blank(from + 1, end, '_');
    push(`${code[from]}${kept ? content : '_'}${code[from]}`);
  };
  // The steps left for finding where regular expressions end, so that a run of unfinished ones stays quick.
  let steps = 4 * code.length;
  /** The index of the `/` that ends the regular expression at `from`, or -1. */
  const regexEnd = (from: number) => {
    let inClass = false;
    for (let j = from + 1; j < code.length && steps > 0; j++, steps--) {
      if (code[j] === '\\') j++;
      else if (code[j] === '\n') return -1;
      else if (inClass) inClass = code[j] !== ']';
      else if (code[j] === '[') inClass = true;
      else if (code[j] === '/') return j;
    }
    return -1;
  };
  const element = (open: string) => {
    push('<jsx');
    modes.push(open === '<>' ? { kind: 'children' } : { kind: 'tag', name: open.slice(1) });
    i += open.length;
  };

  while (i < code.length) {
    const mode = modes.at(-1)!;
    const c = code[i]!;
    if (mode.kind === 'template') {
      let j = i;
      while (j < code.length && code[j] !== '`' && !(code[j] === '$' && code[j + 1] === '{')) j += code[j] === '\\' ? 2 : 1;
      j = Math.min(j, code.length);
      if (j > i) blank(i, j, '_');
      i = j;
      if (code[j] === '`') {
        modes.pop();
        push('`');
        i++;
      } else if (code[j] === '$') {
        modes.push({ kind: 'code', inTemplate: true });
        push('${');
        i += 2;
      }
      continue;
    }
    if (mode.kind === 'children') {
      if (c === '{') {
        modes.push({ kind: 'code' });
        push('{');
        i++;
      } else if (code.startsWith('</', i)) {
        const end = code.indexOf('>', i);
        i = end < 0 ? code.length : end + 1;
        modes.pop();
        push('jsx>');
      } else {
        const open = c === '<' ? at(JSX_OPEN) : undefined;
        if (open) element(open);
        else {
          // Text, which may hold anything, apostrophes and the names of functions included.
          let j = i + 1;
          while (j < code.length && code[j] !== '<' && code[j] !== '{') j++;
          blank(i, j, ' ');
          i = j;
        }
      }
      continue;
    }
    if (c === '\n') {
      nl = true;
      i++;
      continue;
    }
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === '/' && (code[i + 1] === '/' || code[i + 1] === '*')) {
      const found = code.indexOf(code[i + 1] === '/' ? '\n' : '*/', i + 2);
      const end = found < 0 ? code.length : code[i + 1] === '/' ? found : found + 2;
      if (code[i + 1] === '*' && code.slice(i, end).includes('\n')) nl = true;
      blank(i, end, ' ');
      i = end;
      continue;
    }
    if (c === '{') {
      modes.push({ kind: 'code' });
      push('{');
      i++;
      continue;
    }
    if (mode.kind === 'tag') {
      if (c === '>' || (c === '/' && code[i + 1] === '>')) {
        modes.pop();
        if (c === '>' && (closed.get(mode.name) ?? -1) > i) modes.push({ kind: 'children' });
        else push('jsx>');
        i += c === '>' ? 1 : 2;
        continue;
      }
      const end = c === '"' || c === "'" ? closing(i, true) : -1;
      if (end >= 0) {
        string(i, end);
        i = end + 1;
        continue;
      }
      const word = at(WORD) ?? c;
      push(word);
      i += word.length;
      continue;
    }
    if (c === '}') {
      const inTemplate = modes.length > 1 && mode.inTemplate;
      if (modes.length > 1) modes.pop();
      push(inTemplate ? '}$' : '}');
      i++;
      continue;
    }
    if (c === '"' || c === "'") {
      // An apostrophe right after a word, as in "Don't" in a piece of text, doesn't start a string.
      const glued = i > 0 && WORD_END.test(code[i - 1]!) && !BEFORE_A_VALUE.has(tokens.at(-1)?.v ?? '');
      const end = glued ? -1 : closing(i, false);
      if (end < 0) {
        push(c);
        i++;
      } else {
        string(i, end);
        i = end + 1;
      }
      continue;
    }
    if (c === '`') {
      SIMPLE_TEMPLATE.lastIndex = i;
      const simple = SIMPLE_TEMPLATE.exec(code);
      if (simple && VALUES.has(simple[1]!)) {
        // A template with nothing to fill in is the same string.
        replace(i, i + simple[0].length, `'${simple[1]}'`);
        push(`'${simple[1]}'`);
        i += simple[0].length;
        continue;
      }
      if (i < lastBacktick) modes.push({ kind: 'template' });
      push('`');
      i++;
      continue;
    }
    if (c === '/' && valueCanStart() && tokens.at(-1)?.v !== '<') {
      const end = regexEnd(i);
      if (end > 0) {
        blank(i + 1, end, '_');
        push('/_/');
        i = end + 1;
        while (/[a-z]/.test(code[i] ?? '')) i++;
        continue;
      }
    }
    if (c === '<') {
      const open = at(JSX_OPEN);
      // Also at the start of a line, where a snippet puts JSX after a statement with no semicolon.
      if (open && (valueCanStart() || (nl && (closed.get(open.slice(1)) ?? -1) > i)) && (open !== '<>' || closed.has(''))) {
        element(open);
        continue;
      }
    }
    const word = at(WORD) ?? at(NUMBER) ?? at(PUNCT) ?? c;
    push(word);
    i += word.length;
  }
  parts.push(code.slice(copied));
  return { masked: parts.join(''), tokens };
}
