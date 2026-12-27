import { build } from 'vite';
import { gzipSync } from 'node:zlib';
import { only } from '../../react-hooklink/scripts/measure.mjs';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

mkdirSync('.generated', {recursive: true});
async function bundle(entry, plugins = []) {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    plugins,
    define: {'process.env.NODE_ENV': '"production"'},
    build: {
      write: false, minify: true, target: 'es2022',
      rolldownOptions: { input: entry, output: {format: 'iife', codeSplitting: false} },
    },
  });
  return result.output.find(file => file.type === 'chunk').code;
}
// Allow the worker to run in a sandbox with no origin and no network permissions.
const worker = await bundle(resolve(dirname(fileURLToPath(import.meta.resolve('@koiwu/react-hooklink-data'))), 'worker.js'));
let replaced = false;
const runtime = await bundle(resolve('scripts/runtime.js'), [{
  name: 'preview-worker',
  enforce: 'pre',
  transform(text, id) {
    if (!id.includes('react-hooklink-data/dist/') || !text.includes('new URL("./worker.js", import.meta.url)')) return;
    replaced = true;
    // The local worker bundle is a self-contained IIFE. A classic worker avoids
    // a module fetch from the sandbox's opaque origin.
    return text.replace('new URL("./worker.js", import.meta.url), { type: "module" }', () =>
      'URL.createObjectURL(new Blob([' + JSON.stringify(worker) + '],{type:"text/javascript"}))');
  },
}]);
if (!replaced) throw new Error('Check the preview worker entry point.');
writeFileSync('.generated/runtime.txt', runtime);
// Include the emitted worker and both stylesheets in the table example. Compress each asset separately.
const tableInput = resolve('.generated/measure-table.js');
writeFileSync(tableInput, `import {DataTable} from '@koiwu/react-hooklink-ui/table';
import {useDataSource} from '@koiwu/react-hooklink-data/react';
import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';
window.example = { DataTable, useDataSource };`);
const tableBuild = await build({
  configFile: false, logLevel: 'error',
  build: {
    write: false, minify: true, target: 'es2022',
    rolldownOptions: { input: tableInput, external: [/^react(\/|$)/] },
  },
});
const tableBytes = tableBuild.output.reduce((sum, file) =>
  sum + gzipSync(file.type === 'chunk' ? file.code : file.source, { level: 9 }).length, 0);
writeFileSync('.generated/table-bytes.json', JSON.stringify(tableBytes));

// What each export of the core package costs an app that imports only it, for the table on the benchmarks page, and
// all of them together. Measured as CI measures the budgets (react-hooklink/scripts/size.mjs), so the numbers match.
const names = Object.keys(await import('@koiwu/react-hooklink'));
const sizes = await Promise.all(names.map(async (name) => [name, (await only([name])).gzipped]));
sizes.sort((a, b) => b[1] - a[1]);
writeFileSync('.generated/sizes.json', JSON.stringify(sizes));
writeFileSync('.generated/size.json', JSON.stringify({ all: (await only(names)).gzipped }));
// The budget CI holds each core export to, from the same notes the spec is built from.
const notes = JSON.parse(readFileSync('../spec/notes/react-hooklink.json', 'utf8'));
const budgets = Object.fromEntries(sizes.map(([name]) => [name, notes[name]?.size?.budget ?? notes.$size.budget]));
writeFileSync('.generated/budgets.json', JSON.stringify({ usual: notes.$size.budget, budgets }));

// The same for each piece of the AI package, with React and the other Hooklink packages left out, as an app that has them already would see.
const aiSizes = [];
const aiPieces = { '@koiwu/react-hooklink-ai': ['useTextStream', 'StreamingText', 'useStickToBottom', 'MessageList', 'fromAISDK', 'useStreamAnnouncer', 'ToolCall', 'useFormSuggestions'], '@koiwu/react-hooklink-ai/data': ['useDataAnswer'] };
for (const [from, pieces] of Object.entries(aiPieces)) for (const name of pieces) {
  aiSizes.push([name, (await only([name], from, ['@koiwu/react-hooklink', '@koiwu/react-hooklink-data'])).gzipped]);
}
writeFileSync('.generated/ai-sizes.json', JSON.stringify(aiSizes));

// When each page's sources last changed, from git, for "Last updated", structured data and the sitemap.
// A checkout without history (or without git) simply shows no dates.
function changed(...paths) {
  try {
    return execFileSync('git', ['log', '-1', '--format=%cs', '--', ...paths], { encoding: 'utf8' }).trim();
  } catch {
    return '';
  }
}
const hooks = {};
for (const file of readdirSync('../react-hooklink/src')) {
  const name = /^([A-Za-z]+)\.tsx?$/.exec(file)?.[1];
  if (name) hooks[name] = changed('../react-hooklink/src/' + file);
}
writeFileSync('.generated/updated.json', JSON.stringify({ site: changed('.'), ui: changed('../react-hooklink-ui/src'), data: changed('../react-hooklink-data/src'), ai: changed('../react-hooklink-ai/src'), hooks }));

// What each core export does on a server and in React Native, from the spec the package ships, for the guides on each.
const spec = JSON.parse(readFileSync('../react-hooklink/docs/spec.json', 'utf8'));
// The signature of every core export and type, for the API part of its page. The package's type file only points to others.
writeFileSync('.generated/signatures.json', JSON.stringify(Object.fromEntries(spec.exports.map((item) => [item.name, item.signature.replaceAll('react.', '')]))));
const atRuntime = spec.exports.filter((item) => item.serverRendering);
writeFileSync('.generated/server.json', JSON.stringify(atRuntime.map((item) => [item.name, item.serverRendering])));
const inNative = (status) => atRuntime.filter((item) => item.platforms?.reactNative.status === status);
writeFileSync('.generated/native.json', JSON.stringify({
  core: {
    works: inNative('works').map((item) => item.name),
    changes: inNative('needs-changes').map((item) => [item.name, item.platforms.reactNative.note]),
    web: inNative('web-only').map((item) => item.name),
  },
}));

// What each package's spec says about the exports that have a page: where they work, and the mistakes they invite.
// Read from the spec rather than written on the page, so a page can't say something the package doesn't.
const facts = {};
for (const dir of ['react-hooklink', 'react-hooklink-ui', 'react-hooklink-data', 'react-hooklink-ai']) {
  const { exports } = JSON.parse(readFileSync(`../${dir}/docs/spec.json`, 'utf8'));
  for (const item of exports) {
    if (!item.serverRendering || facts[item.name]) continue;
    const { status, note } = item.platforms.reactNative;
    facts[item.name] = {
      package: dir,
      status: item.status,
      client: !!item.client,
      server: item.serverRendering,
      native: status,
      ...(note ? { nativeNote: note } : {}),
      ...(item.role ? { role: item.role } : {}),
      ...(item.keyboard ? { keyboard: item.keyboard } : {}),
      ...(item.sensitive.length ? { sensitive: item.sensitive.map((entry) => entry.note) } : {}),
      ...(item.traps.length ? { traps: item.traps.map((trap) => [trap.text, ...(trap.rule ? [trap.rule.replace('hooklink/', '')] : [])]) } : {}),
    };
  }
}
writeFileSync('.generated/facts.json', JSON.stringify(facts));
