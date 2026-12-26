import { readCode } from './read';

/** A token of a statement, or a bracketed group of them. */
interface Part {
  v: string;
  inner?: Part[];
  /** A block whose last statement is `return` or `throw`. */
  leaves?: boolean;
}

type Test =
  | { kind: 'and' | 'or'; sides: Test[] }
  | { kind: 'not'; of: Test }
  | { kind: 'compare'; equal: boolean; left: Test; right: Test }
  | { kind: 'name'; name: string }
  | { kind: 'text'; value: string }
  | { kind: 'other' };

// Constants set from a condition, such as `const isDev = import.meta.env.DEV`: whether each one being true, or
// false, means this is a development build.
type Constants = Map<string, [boolean, boolean]>;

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
function implies(test: Test, truth: boolean, constants: Constants): boolean {
  switch (test.kind) {
    case 'not':
      return implies(test.of, !truth, constants);
    case 'and':
    case 'or': {
      const side = (each: Test) => implies(each, truth, constants);
      // `a && b` true means both are true, and `a || b` false means both are false. Otherwise it could be either.
      return (test.kind === 'and') === truth ? test.sides.some(side) : test.sides.every(side);
    }
    case 'compare': {
      const flag = (side: Test) => (side.kind === 'name' && (side.name === 'true' || side.name === 'false') ? side.name === 'true' : undefined);
      const [name, other] = test.left.kind === 'text' || flag(test.left) !== undefined ? [test.right, test.left] : [test.left, test.right];
      const equal = test.equal === truth;
      // `import.meta.env.DEV === false` is `!import.meta.env.DEV`.
      const value = flag(other);
      if (value !== undefined) return implies(name, equal === value, constants);
      if (name.kind !== 'name' || other.kind !== 'text' || !['process.env.NODE_ENV', 'import.meta.env.MODE'].includes(name.name)) return false;
      return other.value === 'production' ? !equal : equal;
    }
    case 'name':
      if (test.name === '__DEV__' || test.name === 'import.meta.env.DEV') return truth;
      if (test.name === 'import.meta.env.PROD') return !truth;
      return constants.get(test.name)?.[truth ? 0 : 1] ?? false;
    default:
      return false;
  }
}

const lastIndexOf = (parts: Part[], v: string) => {
  let i = parts.length - 1;
  while (i >= 0 && parts[i]!.v !== v) i--;
  return i;
};

const split = (parts: Part[], v: string) => {
  const out: Part[][] = [[]];
  for (const part of parts) {
    if (part.v === v) out.push([]);
    else out.at(-1)!.push(part);
  }
  return out;
};

// Tokens after which a new expression starts.
const STARTS = new Set(['=', '=>', 'return', 'await', 'yield', ',', '+=', '-=', '&&=', '||=', '??=']);

/** Whether what follows the first `end` parts of a statement runs only in development: `if`, `?:`, `&&`, `||`. */
function guardedBy(statement: Part[], end: number, constants: Constants): boolean {
  // Only the end of a very long statement is read, so that many calls in one stay quick.
  const parts = statement.slice(Math.max(0, end - 120), end);
  const dev = (condition: Part[], truth: boolean) => implies(parseTest(condition), truth, constants);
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
    let colon = -1;
    for (let j = q + 1, depth = 0; j < rest.length && colon < 0; j++) {
      if (rest[j]!.v === '?') depth++;
      else if (rest[j]!.v === ':' && depth-- === 0) colon = j;
    }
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

const OPENING = new Set(['(', '[', '{', '<jsx', '${']);
const CLOSING = new Set([')', ']', '}', 'jsx>', '}$']);
// Tokens a statement goes on after, or before, across a line break.
const GOES_ON = new Set(['&&', '||', '??', '?', ':', '=', ',', '=>', '+', '-', '*', '/', '%', '**', '.', '?.', '===', '!==', '==', '!=', '<', '>', '<=', '>=', '+=', '-=', 'else']);
const CONTINUES = new Set(['&&', '||', '??', '?', ':', '.', '?.', ')', ']', '=', '===', '!==', '==', '!=', 'else', ',', '=>']);
// A `{` after one of these starts an object, not a block.
const BEFORE_AN_OBJECT = new Set(['=', ',', ':', '?', '&&', '||', '??', '+=', '-=', '&&=', '||=', '??=', '...', 'return', 'yield', 'await']);
// Statements that end with their block.
const WITH_BLOCK = new Set(['if', 'for', 'while', 'switch', 'try', 'function', 'class', 'export', 'async', 'else', 'do', '{']);

/** Whether a new line before `next` ends `statement`, as automatic semicolons would. */
function endsBefore(statement: Part[], next: string): boolean {
  const last = statement.at(-1);
  if (!last || GOES_ON.has(last.v) || CONTINUES.has(next)) return false;
  // `if (…)`, `for (…)` and `while (…)` go on to their body.
  return !(last.v === '(' && ['if', 'for', 'while', 'switch'].includes(statement.at(-2)?.v ?? ''));
}

interface Frame {
  open: string;
  // The statement around this group, and how much of it came before the group opened.
  outer: Part[];
  before: number;
  /** Whether everything in the group runs only in development, once worked out. */
  guarded?: boolean;
  statement: Part[];
  /** After an early return in production, the rest of the block runs only in development. */
  early: boolean;
  leaves: boolean;
  blockDone: boolean;
}

const newFrame = (open: string, outer: Part[]): Frame => ({ open, outer, before: outer.length, statement: [], early: false, leaves: false, blockDone: false });

// Whether some `inspector.enable()` runs without a development condition around it: in its own statement, on a
// block that holds it, or as an early return before it, as the lint rule inspector-in-production reads it.
// The code is read once, and each block's condition is worked out once, so that any input stays quick.
function inspectorUnguarded(code: string): boolean {
  if (!/\binspector\.enable\(/.test(code)) return false;
  const constants: Constants = new Map();
  const frames: Frame[] = [{ ...newFrame('', []), guarded: false }];
  const guardedHere = () => {
    let from = frames.length - 1;
    while (from > 0 && frames[from]!.guarded === undefined) from--;
    for (let depth = from + 1; depth < frames.length; depth++) {
      const frame = frames[depth]!;
      const parent = frames[depth - 1]!;
      frame.guarded = parent.guarded || parent.early || guardedBy(frame.outer, frame.before, constants);
    }
    const frame = frames.at(-1)!;
    return frame.guarded || frame.early || guardedBy(frame.statement, frame.statement.length, constants);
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
      if (implies(parseTest(statement[1]!.inner!), false, constants)) frame.early = true;
    }
    const declared = first === 'export' ? statement.slice(1) : statement;
    const equals = declared.findIndex((p) => p.v === '=');
    if (declared[0]?.v === 'const' && equals > 1) {
      const test = parseTest(declared.slice(equals + 1));
      constants.set(declared[1]!.v, [implies(test, true, constants), implies(test, false, constants)]);
    }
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
      frames.push(newFrame(v, frame.statement));
    } else if (CLOSING.has(v)) {
      if (frames.length === 1) continue;
      const inner = frame.statement.slice();
      finish(frame);
      frames.pop();
      const parent = frames.at(-1)!;
      parent.statement.push({ v: frame.open, inner, leaves: frame.leaves });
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
      frame.statement.push({ v });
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
    .replace(/(?<![\w$])inspector\s{0,20}(?:(?:\?\.\s{0,20})?\[\s{0,20}(['"])enable\1\s{0,20}\]|\?\.\s{0,20}enable(?![\w$]))/g, 'inspector.enable')
    .replace(/(?<![\w$])inspector\.enable\s{0,20}\?\.\s{0,20}\(/g, 'inspector.enable(')
    .replace(/(?<![\w$.])([A-Za-z_$][\w$]{0,80})\??\.enable\(/g, (call, name: string) => (objects.has(name) ? 'inspector.enable(' : call))
    .replace(/(?<![\w$.])([A-Za-z_$][\w$]{0,80})\(\)/g, (call, name: string) => (functions.has(name) ? 'inspector.enable()' : call));
}

/** Whether the code imports `sheet` itself, for its effect or its default, rather than only mentioning it. */
const importsSheet = (code: string, sheet: string) => new RegExp(String.raw`\bimport(?![\w$])[^;'"()]{0,300}?['"]${sheet.replace(/[./]/g, '\\$&')}['"]`).test(code);

// A read of `.sum` or `.mean`, such as `stats.sum` or `stats['mean']`, and the ways of turning it into a number: a
// conversion, a unary `+` or `-`, or arithmetic. A `+` between two values is left alone, since it joins text.
const READ = String.raw`[A-Za-z_$][\w$]{0,80}(?:\??\.[A-Za-z_$][\w$]{0,80}){0,4}(?:\??\.(?:sum|mean)\b|(?:\?\.)?\[['"](?:sum|mean)['"]\])`;
const AS_NUMBER = [
  /(?:Number|parseFloat|parseInt)\s*\([^)]{0,200}?\b(?:sum|mean)\b/,
  new RegExp(String.raw`(?:^|[=(\[{,:?;&|!<>]|\breturn)[ \t]{0,20}[+\-](?![+\-=])\s{0,20}${READ}`, 'm'),
  new RegExp(String.raw`(?<![\w$.])${READ}[ \t]{0,20}(?:\*|%|-(?!>)|\/(?![\/*>]))`),
  new RegExp(String.raw`[\w$)\]][ \t]{0,20}(?:\*\*?|%|-|\/(?![\/*>]))\s{0,20}${READ}`),
];

// The mistakes that give wrong results without an error, found in a piece of code. Each is a warning to
// look at, since a snippet does not show the whole app. Each ends with the id of the lint rule that checks the
// same thing on parsed code, and how much it matters (the spec's trap levels); tests hold both to the lint plugin,
// and both checkers to the snippets in spec/cases/.
export function checkSnippet(snippet: string): string[] {
  const found: string[] = [];
  // Comments, JSX text and what's inside strings are taken out, so that only code counts.
  const code = readCode(snippet).masked;
  // The same rule as the lint plugin's decimal-without-scale, read from text since a snippet may not parse.
  // Both are held to spec/cases/decimal-without-scale.json.
  // A column spec `{ type: 'decimal' }` with no scale in the same braces, or the shorthand `amount: 'decimal'`
  // directly inside the columns. One pass over the braces finds both, so that the time grows with the code's length
  // and not with its square: the public server runs this on whatever it is sent.
  // An empty spread adds nothing, so it is taken out first. Outside a column, `type: 'decimal'` means other things,
  // so the snippet has to name columns or a call that takes them.
  const flat = code.replace(/\.\.\.\s{0,20}(?:\{\s{0,20}\}|\(\s{0,20}\{\s{0,20}\}\s{0,20}\))/g, '');
  const declares = /columns|(?:openFile|setColumnType)\s{0,20}\(|(?::|satisfies)\s{0,20}Column(?:Spec|Type)/i.test(code);
  // Columns are `columns: {`, a variable named after columns, or one passed as `columns:`.
  const passed = new Set([...code.matchAll(/\bcolumns\s{0,20}:\s{0,20}([A-Za-z_$][\w$]{0,80})/g)].map((m) => m[1]!));
  const holdsColumns = (before: string) => {
    if (/\bcolumns\s{0,20}:\s{0,20}$/.test(before)) return true;
    const name = /\b(?:const|let|var)\s{1,20}([A-Za-z_$][\w$]{0,80})[^=;{}]{0,80}=\s{0,20}$/.exec(before)?.[1];
    return name !== undefined && (/column/i.test(name) || passed.has(name));
  };
  const entry = /\b(?!type\b)\w+['"]?\s{0,20}:\s{0,20}['"]decimal['"]/;
  let shorthand = false;
  let spec = false;
  // For each open brace, whether it holds columns, and its own text without what is inside further braces.
  const open: Array<{ columns: boolean; text: string }> = [];
  let from = 0;
  const take = (end: number) => {
    const level = open.at(-1);
    if (!level) return;
    const piece = flat.slice(from, end);
    if (level.columns && entry.test(piece)) shorthand = true;
    level.text += piece;
  };
  for (const brace of flat.matchAll(/[{}]/g)) {
    take(brace.index);
    // What opens the brace is the text since the one before it, so a run of braces costs next to nothing.
    if (brace[0] === '{') open.push({ columns: holdsColumns(flat.slice(Math.max(from, brace.index - 200), brace.index)), text: '' });
    else {
      const { text } = open.pop() ?? { text: '' };
      if (/\btype['"]?\s*:\s*['"]decimal['"]/.test(text) && !/\bscale\b|\.\.\./.test(text)) spec = true;
    }
    from = brace.index + 1;
  }
  take(flat.length);
  const bare = /\bsetColumnType!?(?:\?\.)?\s{0,20}\([^()]{0,200},\s{0,20}['"]decimal['"](?:\s{1,20}(?:as|satisfies)\s{1,20}\w{1,40})?\s{0,20}\)/.test(code);
  if ((declares && spec) || shorthand || bare) {
    found.push('A decimal column has no scale. It is then guessed from the first rows, and later values with more places are invalid and left out of sums. Declare { type: "decimal", scale: N }. (hooklink/decimal-without-scale, required)');
  }
  const imports = importsOf(code);
  for (const [entry, sheet, subject, components] of STYLESHEETS) {
    const styled = new Set<string>(components.split(' '));
    const used = imports.some((i) => i.source === entry && i.names.some((n) => n.name === '*' || styled.has(n.name)));
    if (used && !importsSheet(code, sheet)) found.push(`${subject} imported without '${sheet}'. Without it they are unstyled: import it here or once in the app. (hooklink/missing-stylesheet, recommended)`);
  }
  const inspector = asInspector(code, imports);
  if (inspector !== undefined && inspectorUnguarded(inspector)) {
    found.push('inspector.enable() is not behind a development check. It copies hook values, saved data included. (hooklink/inspector-in-production, recommended)');
  }
  if (AS_NUMBER.some((pattern) => pattern.test(code))) {
    found.push('A sum or mean is turned into a JavaScript number, which rounds it. Show the text the engine returns. (hooklink/sum-as-number, required)');
  }
  return found;
}
