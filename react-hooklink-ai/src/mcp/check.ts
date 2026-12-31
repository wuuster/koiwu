import type { Page } from './docs';
import { readCode } from './read';
import { boundNames, breaksAt, CLOSING, declared, DECLARES, endsBefore, group, isName, OPENING, parametersOf, Scope, split, walk, type Part, type Place } from './tree';

type Test =
  | { kind: 'and' | 'or'; sides: Test[] }
  | { kind: 'not'; of: Test }
  | { kind: 'compare'; equal: boolean; left: Test; right: Test }
  | { kind: 'name'; name: string }
  | { kind: 'text'; value: string }
  | { kind: 'other' };

const OTHER: Test = { kind: 'other' };

/** A condition read from its tokens, with JavaScript's precedence for `!`, `===`, `&&` and `||`. */
function parseTest(parts: Part[], depth = 0): Test {
  if (depth > 30) return OTHER;
  let i = 0;
  const chain = (kind: 'and' | 'or', operator: string, next: () => Test): Test => {
    const sides = [next()];
    while (parts[i]?.v === operator) {
      i++;
      sides.push(next());
    }
    return sides.length > 1 ? { kind, sides } : sides[0]!;
  };
  const primary = (): Test => {
    const part = parts[i++];
    if (!part) return OTHER;
    if (part.v === '(') return parseTest(part.inner!, depth + 1);
    if (part.v[0] === "'" || part.v[0] === '"') return { kind: 'text', value: part.v.slice(1, -1) };
    if (!/^[\p{ID_Start}$_]/u.test(part.v)) return OTHER;
    // A name such as import.meta.env.DEV or process.env['NODE_ENV']. What a call returns can't be read.
    let name = part.v;
    let called = false;
    for (;;) {
      const next = parts[i];
      if ((next?.v === '.' || next?.v === '?.') && parts[i + 1]) {
        name += `.${parts[i + 1]!.v}`;
        i += 2;
      } else if (next?.v === '[' && next.inner?.length === 1 && /^['"]/.test(next.inner[0]!.v)) {
        name += `.${next.inner[0]!.v.slice(1, -1)}`;
        i++;
      } else if (next?.v === '(' || next?.v === '[') {
        called = true;
        i++;
      } else return called ? OTHER : { kind: 'name', name };
    }
  };
  const unary = (): Test => {
    let nots = 0;
    while (parts[i]?.v === '!') {
      i++;
      nots++;
    }
    const test = primary();
    return nots % 2 ? { kind: 'not', of: test } : test;
  };
  const compare = (): Test => {
    let test = unary();
    const operator = parts[i]?.v;
    if (operator === '===' || operator === '!==' || operator === '==' || operator === '!=') {
      i++;
      test = { kind: 'compare', equal: operator[0] === '=', left: test, right: unary() };
    }
    // Anything else, such as `count > 0`, is a value that can't be read.
    while (i < parts.length && parts[i]!.v !== '&&' && parts[i]!.v !== '||') {
      i++;
      test = OTHER;
    }
    return test;
  };
  return chain('or', '||', () => chain('and', '&&', compare));
}

/** Whether `test` turning out `truth` means this is a development build, as in the lint rule. */
function implies(test: Test, truth: boolean, scope: Scope): boolean {
  switch (test.kind) {
    case 'not':
      return implies(test.of, !truth, scope);
    case 'and':
    case 'or': {
      const side = (each: Test) => implies(each, truth, scope);
      // `a && b` true means both are true, and `a || b` false means both are false. Otherwise it could be either.
      return (test.kind === 'and') === truth ? test.sides.some(side) : test.sides.every(side);
    }
    case 'compare': {
      const flag = (side: Test) => (side.kind === 'name' && (side.name === 'true' || side.name === 'false') ? side.name === 'true' : undefined);
      const [name, other] = test.left.kind === 'text' || flag(test.left) !== undefined ? [test.right, test.left] : [test.left, test.right];
      const equal = test.equal === truth;
      // `import.meta.env.DEV === false` is `!import.meta.env.DEV`.
      const value = flag(other);
      if (value !== undefined) return implies(name, equal === value, scope);
      if (name.kind !== 'name' || other.kind !== 'text' || !['process.env.NODE_ENV', 'import.meta.env.MODE'].includes(name.name)) return false;
      return other.value === 'production' ? !equal : equal;
    }
    case 'name':
      if (test.name === '__DEV__' || test.name === 'import.meta.env.DEV') return truth;
      if (test.name === 'import.meta.env.PROD') return !truth;
      // A constant set from a condition, such as `const isDev = import.meta.env.DEV`.
      return scope.find(test.name)?.dev?.[truth ? 0 : 1] ?? false;
    default:
      return false;
  }
}

const lastIndexOf = (parts: Part[], v: string) => {
  let i = parts.length - 1;
  while (i >= 0 && parts[i]!.v !== v) i--;
  return i;
};

/** The index of the `:` that goes with the `?` at `question`, or -1. */
function colonOf(parts: Part[], question: number): number {
  for (let j = question + 1, depth = 0; j < parts.length; j++) {
    if (parts[j]!.v === '?') depth++;
    else if (parts[j]!.v === ':' && depth-- === 0) return j;
  }
  return -1;
}

/** Binds what a `const`, `let` or `var` at `parts[i]` declares. Only a `const` keeps what it is set to. */
function declare(parts: Part[], i: number, scope: Scope) {
  const constant = parts[i]!.v === 'const';
  for (const { target, init } of declared(parts, i)) {
    if (target.inner) for (const [name, binding] of boundNames(target)) scope.set(name, binding);
    else if (!constant || !init) scope.set(target.v, {});
    else {
      const test = parseTest(init);
      scope.set(target.v, { dev: [implies(test, true, scope), implies(test, false, scope)], sum: isSum(init, scope) });
    }
  }
}

// Tokens after which a new expression starts.
const STARTS = new Set(['=', '=>', 'return', 'await', 'yield', ',', '+=', '-=', '&&=', '||=', '??=']);

/** Whether what follows the first `end` parts of a statement runs only in development: `if`, `?:`, `&&`, `||`. */
function guardedBy(statement: Part[], end: number, scope: Scope): boolean {
  // Only the end of a very long statement is read, so that many calls in one stay quick.
  const parts = statement.slice(Math.max(0, end - 120), end);
  // An arrow function's parameters hide outer names in its body.
  const arrow = lastIndexOf(parts, '=>');
  const parameters = arrow > 0 ? parametersOf(parts, arrow + 1) : undefined;
  const local = parameters ? new Scope(scope, boundNames(parameters)) : scope;
  const dev = (condition: Part[], truth: boolean) => implies(parseTest(condition), truth, local);
  let i = 0;
  // A `case`, `default` or label before the statement.
  if (parts[0]?.v === 'case' || parts[1]?.v === ':') i = parts.findIndex((part) => part.v === ':') + 1;
  // The conditions of earlier branches of an if/else chain, which are all false here.
  const failed: Part[][] = [];
  while (i < parts.length) {
    if (parts[i]!.v === 'else') {
      i++;
      if (failed.some((condition) => dev(condition, false))) return true;
    }
    if (parts[i]?.v !== 'if' || parts[i + 1]?.v !== '(') break;
    const condition = parts[i + 1]!.inner!;
    const next = parts.findIndex((part, j) => j > i + 1 && part.v === 'else');
    if (next < 0) {
      if (dev(condition, true)) return true;
      i += 2;
      break;
    }
    failed.push(condition);
    i = next;
  }
  let start = i;
  for (let j = i; j < parts.length; j++) if (STARTS.has(parts[j]!.v)) start = j + 1;
  let rest = parts.slice(start);
  // In `a ? b : c`, a is true in b and false in c.
  for (let q = rest.findIndex((p) => p.v === '?'); q >= 0; q = rest.findIndex((p) => p.v === '?')) {
    const colon = colonOf(rest, q);
    if (dev(rest.slice(lastIndexOf(rest.slice(0, q), ':') + 1, q), colon < 0)) return true;
    rest = rest.slice((colon < 0 ? q : colon) + 1);
  }
  // A property name or a label before the expression.
  rest = rest.slice(lastIndexOf(rest, ':') + 1);
  // `a || b` runs b when a is false, and `a && b` when a is true.
  const sides = split(rest, '||');
  if (sides.slice(0, -1).some((side) => dev(side, false))) return true;
  return split(sides.at(-1)!, '&&').slice(0, -1).some((side) => dev(side, true));
}

// A `{` after one of these starts an object, not a block.
const BEFORE_AN_OBJECT = new Set(['=', ',', ':', '?', '&&', '||', '??', '+=', '-=', '&&=', '||=', '??=', '...', 'return', 'yield', 'await']);
// Statements that end with their block.
const WITH_BLOCK = new Set(['if', 'for', 'while', 'switch', 'try', 'function', 'class', 'export', 'async', 'else', 'do', '{']);

interface Frame {
  open: string;
  // The statement around this group, and how much of it came before the group opened.
  outer: Part[];
  before: number;
  /** Whether everything in the group runs only in development, once worked out. */
  guarded?: boolean;
  statement: Part[];
  /** The names in scope in the group. */
  scope: Scope;
  nl: boolean;
  /** After an early return in production, the rest of the block runs only in development. */
  early: boolean;
  leaves: boolean;
  blockDone: boolean;
}

const newFrame = (open: string, outer: Part[], scope: Scope, nl: boolean): Frame => ({ open, outer, before: outer.length, statement: [], scope, nl, early: false, leaves: false, blockDone: false });

// Whether some `inspector.enable()` runs without a development condition around it: in its own statement, on a
// block that holds it, or as an early return before it, as the lint rule inspector-in-production reads it.
// The code is read once, and each block's condition is worked out once, so that any input stays quick.
function inspectorUnguarded(code: string): boolean {
  if (!/\binspector\.enable\b/.test(code)) return false;
  const frames: Frame[] = [{ ...newFrame('', [], new Scope(), false), guarded: false }];
  const guardedHere = () => {
    let from = frames.length - 1;
    while (from > 0 && frames[from]!.guarded === undefined) from--;
    for (let depth = from + 1; depth < frames.length; depth++) {
      const frame = frames[depth]!;
      const parent = frames[depth - 1]!;
      frame.guarded = parent.guarded || parent.early || guardedBy(frame.outer, frame.before, parent.scope);
    }
    const frame = frames.at(-1)!;
    return frame.guarded || frame.early || guardedBy(frame.statement, frame.statement.length, frame.scope);
  };
  const finish = (frame: Frame) => {
    const statement = frame.statement;
    frame.statement = [];
    frame.blockDone = false;
    const first = statement[0]?.v;
    if (first === undefined) return;
    frame.leaves = first === 'return' || first === 'throw';
    const then = statement[2];
    if (first === 'if' && statement[1]?.v === '(' && !statement.some((p) => p.v === 'else') && (then?.v === 'return' || then?.v === 'throw' || (then?.v === '{' && then.leaves))) {
      if (implies(parseTest(statement[1]!.inner!), false, frame.scope)) frame.early = true;
    }
    const at = first === 'export' ? 1 : 0;
    if (DECLARES.has(statement[at]?.v ?? '')) declare(statement, at, frame.scope);
    else if (statement[at]?.v === 'function' && isName(statement[at + 1]?.v)) frame.scope.set(statement[at + 1]!.v, {});
  };
  const { tokens } = readCode(code);
  let calls = 0;
  for (let i = 0; i < tokens.length; i++) {
    const { v, nl } = tokens[i]!;
    const frame = frames.at(-1)!;
    // A block ends an `if`, a loop or a function, unless `else`, `catch` or `finally` follows.
    if (frame.blockDone) {
      if (v === 'else' || v === 'catch' || v === 'finally') frame.blockDone = false;
      else finish(frame);
    }
    if (nl && (frame.open === '' || frame.open === '{') && endsBefore(frame.statement, v)) finish(frame);
    if (OPENING.has(v)) {
      // A function's parameters hide outer names in its body.
      const parameters = v === '{' ? parametersOf(frame.statement, frame.statement.length) : undefined;
      const scope = v === '{' ? new Scope(frame.scope, parameters ? boundNames(parameters) : []) : frame.scope;
      frames.push(newFrame(v, frame.statement, scope, nl));
    } else if (CLOSING.has(v)) {
      if (frames.length === 1) continue;
      const inner = frame.statement.slice();
      finish(frame);
      frames.pop();
      const parent = frames.at(-1)!;
      parent.statement.push({ v: frame.open, nl: frame.nl, inner, leaves: frame.leaves });
      const block = v === '}' && (parent.open === '' || parent.open === '{') && !BEFORE_AN_OBJECT.has(parent.statement.at(-2)?.v ?? '');
      if (block && WITH_BLOCK.has(parent.statement[0]!.v)) parent.blockDone = true;
    } else if (v === ';') {
      if (tokens[i + 1]?.v !== 'else') finish(frame);
    } else {
      if (v === 'inspector' && tokens[i + 1]?.v === '.' && tokens[i + 2]?.v === 'enable' && tokens[i + 3]?.v === '(') {
        if (!guardedHere()) return true;
        // No real snippet turns the inspector on this often: stopping here keeps any input quick.
        if (++calls > 50) return false;
      }
      frame.statement.push({ v, nl });
    }
  }
  return false;
}

// The entries whose components are unstyled without a stylesheet, as the lint rule missing-stylesheet has them. The
// component names are the specs' (a test holds them to it), so a hook, a constant or a type from there isn't one.
export const STYLESHEETS = [
  ['@koiwu/react-hooklink-ui/forms', '@koiwu/react-hooklink-ui/forms.css', 'The forms components are', 'Checkbox CheckboxGroup Combobox CurrencyField DateField ErrorSummary Field FileDrop NumberField Pagination PasswordField ProgressBar RadioGroup SearchField Select Skeleton Slider StateSwitch Steps SubmitButton Switch TextArea TextField Tooltip'],
  ['@koiwu/react-hooklink-ui/table', '@koiwu/react-hooklink-ui/table.css', 'The table components are', 'ColumnFilter DataFilters DataTable'],
  ['@koiwu/react-hooklink-ui/charts', '@koiwu/react-hooklink-ui/charts.css', 'The charts components are', 'AreaChart BarChart CandlestickChart DonutChart Histogram LineChart ScatterChart Sparkline StatCard'],
  ['@koiwu/react-hooklink-ai', '@koiwu/react-hooklink-ai/styles.css', 'ToolCall, StreamingText or MessageList is', 'MessageList StreamingText ToolCall'],
] as const;

interface Import {
  source: string;
  // The value names it brings in, `*` for a whole module, with the names they go by here.
  names: Array<{ name: string; local: string }>;
}

/** The `import { … } from` and `import * as … from` statements of a snippet, without the types they import. */
function importsOf(code: string): Import[] {
  const statement = /\bimport(?![\w$])\s{0,20}(type\s{1,20})?(?:[A-Za-z_$][\w$]{0,80}\s{0,20},\s{0,20})?(?:\{([^{}]{0,2000})\}|\*\s{0,20}as\s{1,20}([A-Za-z_$][\w$]{0,80}))\s{0,20}from\s{0,20}['"]([^'"\n]{0,200})['"]/g;
  return [...code.matchAll(statement)].map(([, typeOnly, braces, namespace, source]) => ({
    source: source!,
    names: typeOnly
      ? []
      : namespace
        ? [{ name: '*', local: namespace }]
        : braces!.split(',').flatMap((part) => {
            const [name, as, local] = part.trim().split(/\s+/);
            return !name || (name === 'type' && as && as !== 'as') ? [] : [{ name, local: as === 'as' && local ? local : name }];
          }),
  }));
}

/** Imports that would not compile, told from the export lists of the installed packages. */
function wrongImports(imports: Import[], pages: Page[]): string[] {
  const listed = pages.filter((p) => p.entries?.length);
  const exports = listed.flatMap((p) => p.exports!);
  const entries = listed.flatMap((p) => p.entries!);
  return imports.flatMap(({ source, names }) => {
    const pkg = source.split('/', 2).join('/');
    if (!listed.some((p) => p.package === pkg) || source.endsWith('.css')) return [];
    if (!entries.includes(source)) {
      const importable = [...new Set(exports.map((e) => e.import!))].filter((e) => e === pkg || e.startsWith(`${pkg}/`));
      return [`There is no '${source}'. Import from ${importable.map((e) => `'${e}'`).join(' or ')}.`];
    }
    // the path of one hook, such as @koiwu/react-hooklink/useDebounce, exports from the package's own list
    const from = exports.some((e) => e.import === source) ? source : pkg;
    // such a path has that hook and its types, and none of the package's other hooks and helpers
    const own = from === source ? '' : source.slice(pkg.length + 1);
    const other = (name: string) => !!own && name !== own && exports.some((e) => e.name === name && e.import === from && e.kind !== 'type' && e.kind !== 'class');
    return names
      .filter(({ name }) => name !== '*' && name !== 'default' && (other(name) || !exports.some((e) => e.name === name && e.import === from)))
      .map(({ name }) => {
        const elsewhere = exports.find((e) => e.name === name)?.import;
        return `'${name}' is not exported by '${source}'.${elsewhere ? ` Import it from '${elsewhere}'.` : ''}`;
      });
  });
}

/**
 * The code with Hooklink's inspector called `inspector`, however the snippet names it: a variable set from it, or
 * `enable` taken out of it. Undefined when the snippet's `inspector` is its own, imported from somewhere else.
 */
function asInspector(code: string, imports: Import[]): string | undefined {
  if (imports.some((i) => i.source !== '@koiwu/react-hooklink' && i.names.some((n) => n.local === 'inspector'))) return undefined;
  const objects = new Set([...code.matchAll(/\b(?:const|let|var)\s{1,20}([A-Za-z_$][\w$]{0,80})\s{0,20}=\s{0,20}inspector(?![\w$.])/g)].map((m) => m[1]!));
  const functions = new Set(
    [...code.matchAll(/\{\s{0,20}enable(?:\s{0,20}:\s{0,20}([A-Za-z_$][\w$]{0,80}))?\s{0,20}\}\s{0,20}=\s{0,20}inspector(?![\w$.])/g)].map((m) => m[1] ?? 'enable'),
  );
  return code
    .replace(/(?<![\w$])inspector\s*(?:(?:\?\.\s*)?\[\s*(['"])enable\1\s*\]|(?:\?\.|\.)\s*enable(?![\w$]))/g, 'inspector.enable')
    .replace(/(?<![\w$])inspector\.enable\s*(?:\?\.)?\s*\(/g, 'inspector.enable(')
    .replace(/(?<![\w$.])([A-Za-z_$][\w$]{0,80})\??\.enable\(/g, (call, name: string) => (objects.has(name) ? 'inspector.enable(' : call))
    .replace(/(?<![\w$.])([A-Za-z_$][\w$]{0,80})\(\)/g, (call, name: string) => (functions.has(name) ? 'inspector.enable()' : call));
}

/** Whether the code imports `sheet` itself, for its effect or its default, rather than only mentioning it. */
const importsSheet = (code: string, sheet: string) => new RegExp(String.raw`\bimport(?![\w$])[^;'"()]{0,300}?['"]${sheet.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')}['"]`).test(code);

// The sum rule, followed as the lint rule sum-as-number follows it.
const CONVERTS = new Set(['Number', 'parseFloat', 'parseInt']);
// Arithmetic turns a sum's text into a number. `+` between two values is left alone, since it joins text.
const ARITHMETIC = new Set(['*', '/', '-', '%', '**']);
const ASSIGNS = new Set(['*=', '/=', '-=', '%=', '**=']);
// Methods that hand the same text on.
const KEEPS_TEXT = new Set(['toString', 'valueOf', 'trim', 'replace', 'replaceAll']);
// Words after which a `+` or `-` is a sign.
const BEFORE_A_SIGN = new Set(['return', 'typeof', 'await', 'yield', 'case', 'delete', 'void', 'throw', 'in', 'of', 'instanceof', 'else', 'do', 'new']);

/** Whether an operator after `part` has it as its left side. */
const endsValue = (part: Part | undefined) => part !== undefined && !BEFORE_A_SIGN.has(part.v) && (part.v === '(' || part.v === '[' || /^(?:[\p{ID_Continue}$'"`]|\/_\/)/u.test(part.v));

/** Where the member chain that ends before `end` starts, as in `a.b['c'](d)!`. */
function chainStart(parts: Part[], end: number): number {
  let i = end - 1;
  while (i > 0) {
    const { v } = parts[i]!;
    const before = parts[i - 1]!.v;
    if (v === '!') i--;
    else if (before === '.' || before === '?.') i -= 2;
    else if ((v === '(' || v === '[') && endsValue(parts[i - 1])) i--;
    else break;
  }
  return Math.max(i, 0);
}

/** The member chain that starts at `start`, or the template. */
function chainAt(parts: Part[], start: number): Part[] {
  let i = start + 1;
  if (parts[start]?.v === '`') {
    while (i < parts.length && parts[i]!.v !== '`') i++;
    i++;
  }
  while (i < parts.length) {
    const { v, nl } = parts[i]!;
    if (v === '!') i++;
    else if ((v === '.' || v === '?.') && parts[i + 1]) i += 2;
    else if ((v === '(' || v === '[') && !nl) i++;
    else break;
  }
  return parts.slice(start, i);
}

/**
 * Whether the expression's value is a sum or a mean: `x.sum` or `x['sum']`, also behind a fallback, a condition, a
 * type assertion, `String()` or a method that keeps the text, or a name that holds one.
 */
function isSum(parts: Part[], scope: Scope, depth = 0): boolean {
  if (depth > 20) return false;
  const of = (next: Part[]) => isSum(next, scope, depth + 1);
  const argument = (call: Part) => of(split(call.inner ?? [], ',')[0]!);
  const question = parts.findIndex((part) => part.v === '?');
  if (question >= 0) {
    const colon = colonOf(parts, question);
    return colon >= 0 && (of(parts.slice(question + 1, colon)) || of(parts.slice(colon + 1)));
  }
  for (const operator of ['??', '||']) {
    const sides = split(parts, operator);
    if (sides.length > 1) return sides.some(of);
  }
  const and = split(parts, '&&');
  if (and.length > 1) return of(and.at(-1)!);
  // `x as string`, `x satisfies T` and `x!` are x.
  let end = parts.findIndex((part, i) => i > 0 && (part.v === 'as' || part.v === 'satisfies'));
  if (end < 0) end = parts.length;
  while (end > 1 && parts[end - 1]!.v === '!') end--;
  const first = parts[0];
  const last = parts[end - 1];
  if (!first || !last) return false;
  if (end === 1) return last.v === '(' ? argument(last) : (scope.find(last.v)?.sum ?? false);
  if (end === 2 && first.v === 'String' && last.v === '(') return argument(last);
  // A template holding one value.
  if (first.v === '`' && last.v === '`') return end === 3 && of(parts[1]!.inner ?? []);
  // From here on only a single member chain is read: `a + b.sum` is not a sum.
  if (chainStart(parts, end) !== 0) return false;
  const before = parts[end - 2]!.v;
  if (last.v === '(') return KEEPS_TEXT.has(before) && of(parts.slice(0, end - 3));
  if (last.v === '[') return last.inner?.length === 1 && /^['"](?:sum|mean)['"]$/.test(last.inner[0]!.v);
  return (before === '.' || before === '?.') && (last.v === 'sum' || last.v === 'mean');
}

/** Whether the part at `at` turns a sum or a mean into a number. */
function convertsSum({ parts, i }: Place, scope: Scope): boolean {
  const { v } = parts[i]!;
  const previous = parts[i - 1]?.v;
  const own = previous !== '.' && previous !== '?.' && previous !== 'new';
  const args = (at: number) => (parts[at]?.v === '(' ? split(parts[at]!.inner ?? [], ',') : []);
  const any = (list: Part[][]) => list.some((arg) => isSum(arg, scope));
  // Number(x), parseFloat(x) and parseInt(x), the same as Number.parseFloat(x), and Math.round(x) and the like.
  if (own && CONVERTS.has(v) && parts[i + 1]?.v === '(') return any(args(i + 1).slice(0, 1));
  if (own && parts[i + 1]?.v === '.' && (v === 'Math' || (v === 'Number' && /^parse(?:Float|Int)$/.test(parts[i + 2]?.v ?? '')))) return any(args(i + 3).slice(0, v === 'Math' ? 20 : 1));
  if (!ARITHMETIC.has(v) && !ASSIGNS.has(v) && v !== '+') return false;
  let left = i - 1;
  while (parts[left]?.v === '!') left--;
  const binary = endsValue(parts[left]);
  if ((v === '+' || v === '-') && !binary) return isSum(chainAt(parts, i + 1), scope);
  if (ARITHMETIC.has(v)) return binary && (isSum(parts.slice(chainStart(parts, i), i), scope) || isSum(chainAt(parts, i + 1), scope));
  return ASSIGNS.has(v) && isSum(chainAt(parts, i + 1), scope);
}

// The decimal rule: an object or a string declares a column only where the lint rule decimal-without-scale reads one.
const COLUMN_NAME = /columns?/i;
const COLUMN_TYPE = /^Column(?:Spec|Type)$/;
const unquoted = (v = '') => v.replace(/^(['"])(.*)\1$/, '$2');
/** Whether the value is the string 'decimal', also with a type after it. */
const isDecimalValue = (value: Part[] | undefined) => /^['"]decimal['"]$/.test(value?.[0]?.v ?? '') && (value!.length === 1 || value![1]!.v === 'as' || value![1]!.v === 'satisfies');

/** The name a `(` at `parts[i]` calls, past `!` and `?.`. */
function calledName(parts: Part[], i: number): string | undefined {
  let j = i - 1;
  while (parts[j]?.v === '!' || parts[j]?.v === '?.') j--;
  return parts[j]?.v;
}

/** An object literal's entries, the keys it surely has, and whether a spread of some value could add more. */
function entriesOf(object: Part, depth = 0): { entries: Array<[string, Part[]]>; keys: Set<string>; unknown: boolean } {
  const entries: Array<[string, Part[]]> = [];
  const keys = new Set<string>();
  let unknown = false;
  for (const item of split(object.inner ?? [], ',')) {
    if (item[0]?.v === '...') {
      let spread = item[1];
      if (spread?.v === '(') spread = spread.inner?.[0];
      if (spread?.v !== '{' || item.length > 2 || depth > 5) unknown = true;
      else {
        const inner = entriesOf(spread, depth + 1);
        for (const key of inner.keys) keys.add(key);
        unknown ||= inner.unknown;
      }
    } else if (item[0]) {
      keys.add(unquoted(item[0].v));
      if (item[1]?.v === ':') entries.push([unquoted(item[0].v), item.slice(2)]);
    }
  }
  return { entries, keys, unknown };
}

/** Whether what is at `at` sits where a column is declared, followed through the variables that hold it. */
function declaresColumn(at: Place, uses: Map<string, Place[]>, seen: Set<string>): boolean {
  for (let place: Place | undefined = at; place; place = place.up) {
    const { parts, i, up } = place;
    if ((parts[i + 1]?.v === 'as' || parts[i + 1]?.v === 'satisfies') && COLUMN_TYPE.test(parts[i + 2]?.v ?? '')) return true;
    if (up && up.parts[up.i]!.v === '(' && /^(?:openFile|setColumnType)$/.test(calledName(up.parts, up.i) ?? '')) return true;
    // Back to where this argument or entry starts, for `columns: …` and `const name = …`.
    let start = i;
    while (start > 0 && i - start < 40 && !['=', ',', ';'].includes(parts[start - 1]!.v) && !breaksAt(parts, start)) start--;
    for (let j = start; j < i; j++) if (parts[j + 1]?.v === ':' && unquoted(parts[j]!.v) === 'columns') return true;
    if (parts[start - 1]?.v !== '=') continue;
    let j = start - 2;
    while (j >= 0 && start - j < 40 && !DECLARES.has(parts[j]!.v) && parts[j]!.v !== ';') j--;
    if (!DECLARES.has(parts[j]?.v ?? '')) continue;
    const name = parts[j + 1]!.v;
    if (COLUMN_NAME.test(name) || parts.slice(j + 2, start - 1).some((part) => COLUMN_TYPE.test(part.v))) return true;
    if (seen.has(name)) return false;
    seen.add(name);
    return (uses.get(name) ?? []).some((use) => declaresColumn(use, uses, seen));
  }
  return false;
}

/** Whether the object at `at` declares a decimal column with no scale, as a spec or as `amount: 'decimal'`. */
function unscaled(at: Place, uses: Map<string, Place[]>, seen: Set<string>): boolean {
  const { parts, i } = at;
  const { entries, keys, unknown } = entriesOf(parts[i]!);
  if (!unknown && !keys.has('scale') && entries.some(([key, value]) => key === 'type' && isDecimalValue(value)) && declaresColumn(at, uses, seen)) return true;
  if (!entries.some(([key, value]) => key !== 'type' && isDecimalValue(value))) return false;
  // `key: { … }` holds columns only when the key is `columns`.
  return parts[i - 1]?.v === ':' ? unquoted(parts[i - 2]?.v) === 'columns' : declaresColumn(at, uses, seen);
}

/** Reads the grouped code once for both rules. */
function readRules(tree: Part[]) {
  let sum = false;
  let decimal = false;
  const objects: Place[] = [];
  // Where each name is used, to follow a variable that holds columns.
  const uses = new Map<string, Place[]>();
  walk(tree, declare, (at, scope) => {
    const { parts, i } = at;
    const { v, inner } = parts[i]!;
    sum ||= convertsSum(at, scope);
    if (v === '{') objects.push(at);
    if (v === '(' && calledName(parts, i) === 'setColumnType' && isDecimalValue(split(inner ?? [], ',')[1])) decimal = true;
    const previous = parts[i - 1]?.v ?? '';
    if (isName(v) && previous !== '.' && previous !== '?.' && !DECLARES.has(previous) && parts[i + 1]?.v !== ':') {
      const list = uses.get(v);
      if (list) list.push(at);
      else uses.set(v, [at]);
    }
  });
  const seen = new Set<string>();
  decimal ||= objects.some((object) => unscaled(object, uses, seen));
  return { sum, decimal };
}

// The mistakes that give wrong results without an error, found in a piece of code. Each is a warning to
// look at, since a snippet does not show the whole app. Each ends with the id of the lint rule that checks the
// same thing on parsed code, and how much it matters (the spec's trap levels); tests hold both to the lint plugin,
// and both checkers to the snippets in spec/cases/.
export function checkSnippet(snippet: string, pages: Page[] = []): string[] {
  const found: string[] = [];
  // Comments, JSX text and what's inside strings are taken out, so that only code counts.
  const { masked: code, tokens } = readCode(snippet);
  const { sum, decimal } = readRules(group(tokens));
  // The same rules as the lint plugin's decimal-without-scale and sum-as-number, read from tokens since a snippet may
  // not parse. Each is held to its cases in spec/cases/.
  if (decimal) {
    found.push('A decimal column has no scale. It is then guessed from the first rows, and later values with more places are invalid and left out of sums. Declare { type: "decimal", scale: N }. (hooklink/decimal-without-scale, required)');
  }
  const imports = importsOf(code);
  found.push(...wrongImports(imports, pages));
  for (const [entry, sheet, subject, components] of STYLESHEETS) {
    const styled = new Set<string>(components.split(' '));
    const used = imports.some((i) => i.source === entry && i.names.some((n) => n.name === '*' || styled.has(n.name)));
    if (used && !importsSheet(code, sheet)) found.push(`${subject} imported without '${sheet}'. Without it they are unstyled: import it here or once in the app. (hooklink/missing-stylesheet, recommended)`);
  }
  const inspector = asInspector(code, imports);
  if (inspector !== undefined && inspectorUnguarded(inspector)) {
    found.push('inspector.enable() is not behind a development check. It copies hook values, saved data included. (hooklink/inspector-in-production, recommended)');
  }
  if (sum) {
    found.push('A sum or mean is turned into a JavaScript number, which rounds it. Show the text the engine returns. (hooklink/sum-as-number, required)');
  }
  return found;
}
