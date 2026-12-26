// The tokens of readCode grouped by their brackets, with the names that blocks, parameters and declarations bind, for
// the rules that need to know what an expression is or what a name stands for. It is not a parser: it reads only the
// shapes those rules look at. The public server runs it on whatever it is sent, so depth and lengths are capped.
import type { Token } from './read';

/** A token, or a bracketed group of tokens named by its opening bracket. */
export interface Part {
  v: string;
  /** A new line came before it. */
  nl: boolean;
  inner?: Part[];
  /** A block whose last statement is `return` or `throw`. */
  leaves?: boolean;
}

/** What a name stands for where it is used, as far as the rules care. An empty one hides an outer name. */
export interface Binding {
  /** Whether the name being true, or false, means this is a development build. */
  dev?: [boolean, boolean];
  /** It holds a sum or a mean. */
  sum?: boolean;
}

export class Scope {
  private readonly names: Map<string, Binding>;
  private readonly root: Scope;

  constructor(
    private readonly parent?: Scope,
    bound: Array<[string, Binding]> = [],
  ) {
    this.names = new Map(bound);
    this.root = parent ? parent.root : this;
  }

  set(name: string, binding: Binding) {
    this.names.set(name, binding);
  }

  /** The nearest binding of `name`. Past 100 blocks up, only the top level is looked at, so any input stays quick. */
  find(name: string): Binding | undefined {
    let binding = this.names.get(name);
    let scope = this.parent;
    for (let up = 0; !binding && scope && up < 100; up++, scope = scope.parent) binding = scope.names.get(name);
    return binding ?? this.root.names.get(name);
  }
}

export const OPENING = new Set(['(', '[', '{', '<jsx', '${']);
export const CLOSING = new Set([')', ']', '}', 'jsx>', '}$']);
export const DECLARES = new Set(['const', 'let', 'var']);

export const isName = (v: string | undefined) => v !== undefined && /^[\p{ID_Start}$_]/u.test(v);

/** The parts between each `v`. */
export const split = (parts: Part[], v: string) => {
  const out: Part[][] = [[]];
  for (const part of parts) {
    if (part.v === v) out.push([]);
    else out.at(-1)!.push(part);
  }
  return out;
};

// Tokens a statement goes on after, or before, across a line break.
const GOES_ON = new Set(['&&', '||', '??', '?', ':', '=', ',', '=>', '+', '-', '*', '/', '%', '**', '.', '?.', '===', '!==', '==', '!=', '<', '>', '<=', '>=', '+=', '-=', 'else']);
const CONTINUES = new Set(['&&', '||', '??', '?', ':', '.', '?.', ')', ']', '=', '===', '!==', '==', '!=', 'else', ',', '=>']);

// Whether a new line before `next` ends a statement whose last two tokens are `earlier` and `last`.
function ends(earlier: string | undefined, last: string | undefined, next: string): boolean {
  if (last === undefined || GOES_ON.has(last) || CONTINUES.has(next)) return false;
  // `if (…)`, `for (…)` and `while (…)` go on to their body.
  return !(last === '(' && ['if', 'for', 'while', 'switch'].includes(earlier ?? ''));
}

/** Whether a new line before `next` ends `statement`, as automatic semicolons would. */
export const endsBefore = (statement: Part[], next: string) => ends(statement.at(-2)?.v, statement.at(-1)?.v, next);

/** Whether a statement ends before `parts[i]`. */
export const breaksAt = (parts: Part[], i: number) => parts[i]!.v === ';' || (parts[i]!.nl && ends(parts[i - 2]?.v, parts[i - 1]?.v, parts[i]!.v));

/** The tokens with what is inside each pair of brackets as one part. Past 100 deep, brackets are left as tokens. */
export function group(tokens: Token[]): Part[] {
  const root: Part[] = [];
  const open: Part[][] = [root];
  let deeper = 0;
  for (const { v, nl } of tokens) {
    const level = open.at(-1)!;
    if (OPENING.has(v)) {
      const part: Part = { v, nl };
      level.push(part);
      if (open.length > 100) deeper++;
      else open.push((part.inner = []));
    } else if (CLOSING.has(v)) {
      if (deeper) deeper--;
      else if (open.length > 1) open.pop();
    } else level.push({ v, nl });
  }
  return root;
}

/** The names a parameter list or a destructuring pattern binds. A `sum` or `mean` taken out of an object holds one. */
export function boundNames(pattern: Part, depth = 0): Array<[string, Binding]> {
  if (!pattern.inner) return isName(pattern.v) ? [[pattern.v, {}]] : [];
  if (depth > 10) return [];
  return split(pattern.inner, ',').flatMap((item): Array<[string, Binding]> => {
    const at = item[0]?.v === '...' ? 1 : 0;
    const first = item[at];
    if (!first) return [];
    if (pattern.v !== '{') return boundNames(first, depth + 1);
    const target = (item[at + 1]?.v === ':' && item[at + 2]) || first;
    if (target.inner) return boundNames(target, depth + 1);
    return isName(target.v) ? [[target.v, { sum: /^['"]?(?:sum|mean)['"]?$/.test(first.v) }]] : [];
  });
}

// Words before a `(…) {` that is not a function's parameters.
const NOT_PARAMETERS = new Set(['if', 'for', 'while', 'switch', 'with', 'await']);

/** The parameters of the function whose body starts at `parts[end]`: `f(a) {`, `(a): T => {`, `a => x`, `catch (a) {`. */
export function parametersOf(parts: Part[], end: number): Part | undefined {
  let i = end - 1;
  const arrow = parts[i]?.v === '=>';
  if (arrow) i--;
  if (parts[i]?.v !== '(') {
    // A return type between the parameters and what follows them.
    for (let j = i; j > 0 && j > i - 8; j--) if (parts[j]!.v === ':' && parts[j - 1]!.v === '(') return parts[j - 1];
    return arrow ? parts[i] : undefined;
  }
  const head = parts[i - 1]?.v;
  return arrow || (head !== undefined && !NOT_PARAMETERS.has(head)) ? parts[i] : undefined;
}

/** What a `const`, `let` or `var` at `parts[i]` declares: each name or pattern, with what it is set to. */
export function declared(parts: Part[], i: number): Array<{ target: Part; init?: Part[] }> {
  const out: Array<{ target: Part; init?: Part[] }> = [];
  // A value can't hold another declaration at its own level, so one ends it too.
  const stops = (j: number) => [',', 'of', 'in'].includes(parts[j]!.v) || DECLARES.has(parts[j]!.v) || breaksAt(parts, j);
  let j = i + 1;
  while (j < parts.length && out.length < 20) {
    const target = parts[j]!;
    // Past a type, to the `=`.
    for (j++; j < parts.length && j - i < 200 && parts[j]!.v !== '=' && !stops(j); j++);
    if (parts[j]?.v !== '=') out.push({ target });
    else {
      const start = ++j;
      while (j < parts.length && j - start < 200 && !((j > start || DECLARES.has(parts[j]!.v)) && stops(j))) j++;
      out.push({ target, init: parts.slice(start, j) });
    }
    if (parts[j]?.v !== ',') break;
    j++;
  }
  return out;
}

/** A part, where it is, and the group it is in. */
export interface Place {
  parts: Part[];
  i: number;
  up?: Place;
}

/**
 * Visits every part with the names in scope where it is. `declare` adds what a declaration binds to its block, and a
 * function's parameters are bound in its body.
 */
export function walk(root: Part[], declare: (parts: Part[], i: number, scope: Scope) => void, visit: (at: Place, scope: Scope) => void) {
  const block = (parts: Part[], scope: Scope, up?: Place) => {
    // Within an arrow function's expression body, its parameters too.
    let local = scope;
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i]!;
      if (part.v === ',' || breaksAt(parts, i)) local = scope;
      if (DECLARES.has(part.v)) declare(parts, i, scope);
      else if ((part.v === 'function' || part.v === 'class') && isName(parts[i + 1]?.v)) scope.set(parts[i + 1]!.v, {});
      const at: Place = { parts, i, up };
      visit(at, local);
      const parameters = part.v === '=>' ? parametersOf(parts, i + 1) : part.v === '{' ? parametersOf(parts, i) : undefined;
      if (part.v === '=>' && parameters) local = new Scope(local, boundNames(parameters));
      if (part.inner) block(part.inner, part.v === '{' ? new Scope(local, parameters ? boundNames(parameters) : []) : local, at);
    }
  };
  block(root, new Scope());
}
