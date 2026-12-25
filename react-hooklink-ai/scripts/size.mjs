// Reports what each export costs an app that imports only it, with React, the core hooks and the data
// package left out, writes the table into README.md, and fails when a budget is passed. Run `npm run build` first.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const root = fileURLToPath(new URL('..', import.meta.url));

async function cost(name, entry) {
  const { outputFiles } = await build({
    stdin: { contents: `export { ${name} } from '@koiwu/react-hooklink-ai${entry}';`, resolveDir: root },
    bundle: true,
    minify: true,
    format: 'esm',
    external: ['react', 'react/jsx-runtime', '@koiwu/react-hooklink', '@koiwu/react-hooklink-data'],
    write: false,
    logLevel: 'silent',
  });
  const output = outputFiles[0].text.replace(/import(\{[^}]*\}from)?"[^"]*";/g, '').trim();
  return gzipSync(output).length;
}

// Gzipped bytes. Raise one only with the reason written here.
// MessageList holds ToolCall, and went from 3000 to 3200 for ToolCall's approval safety: buttons of their own for
// each call, the focus that moves with them, and an announcement that survives StrictMode.
const BUDGETS = { useStreamAnnouncer: ['', 700], ToolCall: ['', 1500], useDataAnswer: ['/data', 2600], useTextStream: ['', 1200], useStickToBottom: ['', 800], StreamingText: ['', 900], MessageList: ['', 3200], fromAISDK: ['', 600], useFormSuggestions: ['', 1400] };

const rows = [];
let over = false;
for (const [name, [entry, budget]] of Object.entries(BUDGETS)) {
  const bytes = await cost(name, entry);
  rows.push([name, bytes]);
  console.log(`${name}: ${bytes} bytes gzipped (budget ${budget})`);
  if (bytes > budget) over = true;
}
rows.push(['styles.css', gzipSync(readFileSync(`${root}dist/styles.css`)).length]);

const table = ['| Import | Gzipped |', '|---|---:|', ...rows.map(([name, bytes]) => `| \`${name}\` | ${(bytes / 1024).toFixed(1)} KB |`)].join('\n');
const readme = readFileSync(`${root}README.md`, 'utf8');
writeFileSync(`${root}README.md`, readme.replace(/<!-- size:start -->[\s\S]*?<!-- size:end -->/, `<!-- size:start -->\n${table}\n<!-- size:end -->`));
if (over) {
  console.error('A size budget is passed.');
  process.exit(1);
}
