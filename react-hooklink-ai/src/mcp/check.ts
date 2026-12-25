// Ways of saying "only outside production". Naming NODE_ENV is not enough: `=== 'production'` is the
// opposite. Each pattern starts at a fixed word, so that matching stays quick on any input.
const DEV_ONLY = [
  /(?<![!\w.])import\.meta\.env\.DEV\b/,
  /!\s*import\.meta\.env\.PROD\b/,
  /(?<![!\w])__DEV__\b/,
  /\bNODE_ENV(?:['"]\])?\s*(?:!==?\s*['"]production['"]|===?\s*['"](?:development|test)['"])/,
  /\bimport\.meta\.env\.MODE\s*(?:!==?\s*['"]production['"]|===?\s*['"]development['"])/,
  /['"]production['"]\s*!==?\s*process\.env\.NODE_ENV\b/,
  /['"]development['"]\s*===?\s*(?:process\.env\.NODE_ENV|import\.meta\.env\.MODE)\b/,
];
// The end of an `if (…)` that is true in production, so that leaving there keeps the rest out of it.
const IN_PRODUCTION = /(?:\bNODE_ENV(?:['"]\])?\s*(?:===?\s*['"]production['"]|!==?\s*['"]development['"])|(?<![!\w.])import\.meta\.env\.PROD|!\s*import\.meta\.env\.DEV)\s*\)/;
const LEAVES_IN_PRODUCTION = new RegExp(`^\\s*if\\s*\\(.*?${IN_PRODUCTION.source}\\s*(?:return|throw)\\b`);
const OPENS_PRODUCTION = new RegExp(`${IN_PRODUCTION.source}\\s*\\{$`);

/** Whether `statement` is an `if (…)` with nothing after it yet. */
function bareIf(statement: string): boolean {
  const start = /^\s*(?:else\s+)?if\s*\(/.exec(statement);
  if (!start) return false;
  let depth = 0;
  for (let i = start[0].length - 1; i < statement.length; i++) {
    if (statement[i] === '(') depth++;
    else if (statement[i] === ')' && --depth === 0) return !statement.slice(i + 1).trim();
  }
  return false;
}

// Whether some `inspector.enable()` runs without a development condition around it: in its own statement,
// on a block that holds it, or as an early return before it. A condition elsewhere in the code is not one.
// The code is read once, a statement at a time.
function inspectorUnguarded(code: string): boolean {
  if (!/\binspector\.enable\(\)/.test(code)) return false;
  // Variables set from such a condition, such as `const isDev = import.meta.env.DEV`.
  const names = new Set(
    [...code.matchAll(/\b(?:const|let)\s+(\w+)\s*=([^;{}\n]*)/g)].filter((m) => DEV_ONLY.some((guard) => guard.test(m[2]!))).map((m) => m[1]!),
  );
  const isDev = (text: string) =>
    DEV_ONLY.some((guard) => guard.test(text)) || [...text.matchAll(/(?<![!\w$.])[A-Za-z_$][\w$]*/g)].some((m) => names.has(m[0]));
  const blocks = [{ guarded: false, production: false, leaves: false }];
  // A statement that goes on to the next line.
  let pending = '';
  let open = 0;
  for (const [, text, end] of code.matchAll(/([^;{}\n]*)([;{}\n]|$)/g)) {
    const block = blocks.at(-1)!;
    // Only the end of a very long statement is kept, so that joining lines stays quick.
    const statement = `${pending}${text}`.slice(-300);
    for (const paren of text!) open += paren === '(' ? 1 : paren === ')' ? -1 : 0;
    const at = statement.search(/\binspector\.enable\(\)/);
    if (at >= 0 && !block.guarded && !isDev(statement.slice(0, at))) return true;
    if (end === '\n' && at < 0 && (open > 0 || /(?:&&|\?)\s*$/.test(statement) || bareIf(statement) || !statement.trim())) {
      pending = `${statement} `;
      continue;
    }
    pending = '';
    open = 0;
    if (LEAVES_IN_PRODUCTION.test(statement)) block.guarded = true;
    if (block.production && /^\s*(?:return|throw)\b/.test(statement)) block.leaves = true;
    if (end === '{') {
      blocks.push({ guarded: block.guarded || isDev(statement), production: OPENS_PRODUCTION.test(`${statement.trimEnd()}{`), leaves: false });
    } else if (end === '}' && blocks.length > 1) {
      const closed = blocks.pop()!;
      if (closed.production && closed.leaves) blocks.at(-1)!.guarded = true;
    }
  }
  return false;
}

// The components that styles.css styles.
const STYLED = new Set(['ToolCall', 'StreamingText', 'MessageList']);

// The mistakes that give wrong results without an error, found in a piece of code. Each is a warning to
// look at, since a snippet does not show the whole app.
export function checkSnippet(code: string): string[] {
  const found: string[] = [];
  // The same rule as the lint plugin's decimal-without-scale, read from text since a snippet may not parse.
  // Both are held to spec/cases/decimal-scale.json.
  // Both are found in one pass over the code, so that the time grows with its length and not with its square:
  // the public server runs this on whatever it is sent.
  // A column spec `{ type: 'decimal' }` with no scale in the same braces.
  const specs = [...code.matchAll(/\{([^{}]*)\}/g)].filter((m) => /\btype['"]?\s*:\s*['"]decimal['"]/.test(m[1]!) && !/\bscale\b|\.\.\./.test(m[1]!));
  // Or the shorthand `amount: 'decimal'` directly inside `columns: {`, before or after nested specs.
  let shorthand = false;
  const inColumns: boolean[] = [];
  let from = 0;
  for (const brace of code.matchAll(/[{}]/g)) {
    if (inColumns.at(-1) && /\b(?!type\b)\w+\s*:\s*['"]decimal['"]/.test(code.slice(from, brace.index))) shorthand = true;
    if (brace[0] === '{') inColumns.push(/\bcolumns\s*:\s*$/.test(code.slice(Math.max(0, brace.index - 40), brace.index)));
    else inColumns.pop();
    from = brace.index + 1;
  }
  if (inColumns.at(-1) && /\b(?!type\b)\w+\s*:\s*['"]decimal['"]/.test(code.slice(from))) shorthand = true;
  if (specs.length || shorthand) {
    found.push('A decimal column has no scale. It is then guessed from the first rows, and later values with more places are invalid and left out of sums. Declare { type: "decimal", scale: N }.');
  }
  for (const [entry, sheet] of [['forms', 'forms.css'], ['table', 'table.css'], ['charts', 'charts.css']] as const) {
    if (code.includes(`@koiwu/react-hooklink-ui/${entry}'`) || code.includes(`@koiwu/react-hooklink-ui/${entry}"`)) {
      if (!code.includes(`@koiwu/react-hooklink-ui/${sheet}`)) found.push(`The ${entry} components are imported without '@koiwu/react-hooklink-ui/${sheet}'. Without it they are unstyled: import it here or once in the app.`);
    }
  }
  const styled = [...code.matchAll(/\bimport\s*\{([^{}]*)\}\s*from\s*['"]@koiwu\/react-hooklink-ai['"]/g)].some((m) =>
    m[1]!.split(',').some((name) => STYLED.has(name.trim().split(/\s/)[0]!)),
  );
  if (styled && !code.includes('@koiwu/react-hooklink-ai/styles.css')) {
    found.push("ToolCall, StreamingText or MessageList is imported without '@koiwu/react-hooklink-ai/styles.css'. Without it they are unstyled: import it here or once in the app.");
  }
  if (inspectorUnguarded(code)) {
    found.push('inspector.enable() is not behind a development check. It copies hook values, saved data included.');
  }
  if (/(?:Number|parseFloat)\s*\([^)]{0,200}?\b(?:sum|mean)\b/.test(code)) {
    found.push('A sum or mean is turned into a JavaScript number, which rounds it. Show the text the engine returns.');
  }
  return found;
}
