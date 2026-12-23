// The mistakes that give wrong results without an error, found in a piece of code. Each is a warning to
// look at, since a snippet does not show the whole app.
export function checkSnippet(code: string): string[] {
  const found: string[] = [];
  // A column spec `{ type: 'decimal' }` with no scale in the same braces, or the shorthand `amount: 'decimal'`.
  const specs = [...code.matchAll(/\{[^{}]*\btype\s*:\s*['"]decimal['"][^{}]*\}/g)].filter((m) => !/\bscale\b/.test(m[0]));
  const shorthand = /\bcolumns\s*:\s*\{[^}]*?\b(?!type\b)\w+\s*:\s*['"]decimal['"]/.test(code);
  if (specs.length || shorthand) {
    found.push('A decimal column has no scale. It is then guessed from the first rows, and later values with more places are invalid and left out of sums. Declare { type: "decimal", scale: N }.');
  }
  for (const [entry, sheet] of [['forms', 'forms.css'], ['table', 'table.css'], ['charts', 'charts.css']] as const) {
    if (code.includes(`@koiwu/react-hooklink-ui/${entry}'`) || code.includes(`@koiwu/react-hooklink-ui/${entry}"`)) {
      if (!code.includes(`@koiwu/react-hooklink-ui/${sheet}`)) found.push(`The ${entry} components are imported without '@koiwu/react-hooklink-ui/${sheet}'. Without it they are unstyled: import it here or once in the app.`);
    }
  }
  if (/\binspector\.enable\(\)/.test(code) && !/import\.meta\.env\.DEV|NODE_ENV/.test(code)) {
    found.push('inspector.enable() is not behind a development check. It copies hook values, saved data included.');
  }
  if (/(?:Number|parseFloat)\s*\([^)]*\b(?:sum|mean)\b/.test(code)) {
    found.push('A sum or mean is turned into a JavaScript number, which rounds it. Show the text the engine returns.');
  }
  return found;
}
