// What an import adds to an app that has React already: one measurement, for CI's size budgets (size.mjs) and the
// website's table of sizes, so that the two always show the same numbers.
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));

/** Bundles `code` the way an app would, with React, and the packages in `external`, left out. */
export async function bundle(code, external = []) {
  const leftOut = ['react', ...external];
  const { outputFiles } = await build({
    stdin: { contents: code, resolveDir: root },
    bundle: true,
    minify: true,
    format: 'esm',
    external: leftOut,
    write: false,
    logLevel: 'silent',
  });
  // Their import lines are dropped too: an app already has them, so only the code bundled is counted.
  const imports = new RegExp(`import(\\{[^}]*\\}from)?"(?:${leftOut.join('|')})(?:/[^"]*)?";`, 'g');
  const output = outputFiles[0].text.replace(imports, '').trim();
  return { minified: output.length, gzipped: output ? gzipSync(output).length : 0 };
}

/** What an app that imports only `names` from `from` adds. */
export const only = (names, from = '@koiwu/react-hooklink', external = []) => bundle(`export { ${names.join(', ')} } from '${from}';`, external);
