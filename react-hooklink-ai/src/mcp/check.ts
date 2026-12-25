// The mistakes that give wrong results without an error, found in a piece of code. Each is a warning to
// look at, since a snippet does not show the whole app.
export function checkSnippet(code: string): string[] {
  const found: string[] = [];
  // The same rule as the lint plugin's decimal-without-scale, read from text since a snippet may not parse.
  // Both are held to spec/cases/decimal-scale.json.
  // A column spec `{ type: 'decimal' }` with no scale in the same braces, or the shorthand `amount: 'decimal'`.
  const specs = [...code.matchAll(/\{[^{}]*\btype['"]?\s*:\s*['"]decimal['"][^{}]*\}/g)].filter((m) => !/\bscale\b|\.\.\./.test(m[0]));
  // Each block is read up to its next brace and then searched, so that the time grows with the length of the
  // code and not with its square: the public server runs this on whatever it is sent.
  const shorthand = [...code.matchAll(/\bcolumns\s*:\s*\{([^{}]*)/g)].some((m) => /\b(?!type\b)\w+\s*:\s*['"]decimal['"]/.test(m[1]!));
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
  if (/(?:Number|parseFloat)\s*\([^)]{0,200}?\b(?:sum|mean)\b/.test(code)) {
    found.push('A sum or mean is turned into a JavaScript number, which rounds it. Show the text the engine returns.');
  }
  return found;
}
