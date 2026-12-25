import { build } from 'vite';
import { gzipSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

mkdirSync('.generated', {recursive: true});
async function bundle(entry, plugins = [], external = []) {
  const result = await build({
    configFile: false,
    logLevel: 'error',
    plugins,
    define: {'process.env.NODE_ENV': '"production"'},
    build: {
      write: false, minify: true, target: 'es2022',
      rolldownOptions: { input: entry, external, output: {format: 'iife', codeSplitting: false} },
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
const measurements = {};
for (const name of ['useBoolean', 'useDebounce', 'createSelectableContext', 'useFocusTrap', 'useForm', 'useAutoSave', 'all']) {
  const input = resolve('.generated/measure.js');
  const spec = name === 'all' ? '* as api' : '{' + name + ' as api}';
  writeFileSync(input, "import " + spec + " from '@koiwu/react-hooklink'; window.example = api;");
  const code = await bundle(input, [], [/^react(\/|$)/]);
  measurements[name] = gzipSync(code, {level: 9}).length;
}
writeFileSync('.generated/size.json', JSON.stringify(measurements));

// What each export of the core package costs an app that imports only it, for the table on the benchmarks page.
const sizes = [];
for (const name of Object.keys(await import('@koiwu/react-hooklink'))) {
  const input = resolve('.generated/measure.js');
  writeFileSync(input, `import {${name} as api} from '@koiwu/react-hooklink'; window.example = api;`);
  sizes.push([name, gzipSync(await bundle(input, [], [/^react(\/|$)/]), { level: 9 }).length]);
}
sizes.sort((a, b) => b[1] - a[1]);
writeFileSync('.generated/sizes.json', JSON.stringify(sizes));
// The budget CI holds each core export to, from the same notes the spec is built from.
const notes = JSON.parse(readFileSync('../spec/notes/react-hooklink.json', 'utf8'));
const budgets = Object.fromEntries(sizes.map(([name]) => [name, notes[name]?.size?.budget ?? notes.$size.budget]));
writeFileSync('.generated/budgets.json', JSON.stringify({ usual: notes.$size.budget, budgets }));

// The same for each piece of the AI package, with React and the other Hooklink packages left out, as an app that has them already would see.
const aiSizes = [];
const aiPieces = { '@koiwu/react-hooklink-ai': ['useTextStream', 'StreamingText', 'useStickToBottom', 'MessageList', 'fromAISDK', 'useStreamAnnouncer', 'ToolCall', 'useFormSuggestions'], '@koiwu/react-hooklink-ai/data': ['useDataAnswer'] };
for (const [from, pieces] of Object.entries(aiPieces)) for (const name of pieces) {
  const input = resolve('.generated/measure.js');
  writeFileSync(input, `import {${name} as api} from '${from}'; window.example = api;`);
  aiSizes.push([name, gzipSync(await bundle(input, [], [/^react(\/|$)/, /^@koiwu\/react-hooklink(-data)?(\/|$)/]), { level: 9 }).length]);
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
