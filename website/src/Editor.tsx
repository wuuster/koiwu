import { published } from './changelog';
import { useEffect, useMemo, useRef, useState } from 'react';
import { transform } from 'sucrase';
import { Copy } from './Controls';
import { packageVersions } from './versions';
import runtime from '../.generated/runtime.txt?raw';
import sample from './showcase/sample.ts?raw';
import forms from '../../node_modules/@koiwu/react-hooklink-ui/dist/forms.css?raw';
import table from '../../node_modules/@koiwu/react-hooklink-ui/dist/table.css?raw';
import charts from '../../node_modules/@koiwu/react-hooklink-ui/dist/charts.css?raw';
import aiStyles from '../../node_modules/@koiwu/react-hooklink-ai/dist/styles.css?raw';

function editable(code: string) {
  const demo = /export function (\w+)\(/.exec(code)?.[1];
  if (!demo || code.includes('export default')) return code;
  if (code.includes('{ file }: { file: File }')) return code + `
import { useMemo as useSample } from 'react';
import { makeStocks } from './sample';

export default function Example() {
  const file = useSample(() => makeStocks(), []);
  return <${demo} file={file} />;
}`;
  if (!code.includes('{ data }:')) return code + '\nexport default ' + demo + ';\n';
  return code + `
import { useState as useLocal, useEffect as useLoad } from 'react';
import { useDataSource as useOrders } from '@koiwu/react-hooklink-data/react';
import { makeOrders, orderColumns } from './sample';

export default function Example() {
  const [files, setFiles] = useLocal<File[]>([]);
  useLoad(() => { void makeOrders(5000, 'csv').then(file => setFiles([file])); }, []);
  const data = useOrders(files.length ? files : null, { columns: orderColumns });
  return <${demo} data={data} />;
}`;
}

const frameCSS = `
*,*::before,*::after{box-sizing:border-box}
html,body{min-width:0;width:100%;max-width:min(100vw,var(--frame,100vw))}
body {margin:0;padding:clamp(10px,4vw,20px);font:1rem/1.55 system-ui;overflow-wrap:anywhere;color:#f8f7ff;background:#11111b}
html[data-hl-theme=light] body {color:#241f32;background:white}
#app,.stack{display:grid;gap:14px;grid-template-columns:minmax(0,1fr)}
.row {display:flex;align-items:center;flex-wrap:wrap;gap:8px}
:where(button,input,textarea,select){font:inherit;border:1px solid #8a81ad;color:inherit;background:#8877bf15;border-radius:9px;padding:8px 12px;box-sizing:border-box;max-width:100%}
button{cursor:pointer} button:disabled{opacity:.5}
p{margin:0} small{display:block} pre{white-space:pre-wrap}
#error{color:var(--hl-color-danger)}
.backdrop{position:fixed;inset:0;background:#0009;display:grid;place-items:center}
.modal{background:var(--hl-color-surface);padding:15px;border-radius:12px}
.resizable{resize:both;overflow:auto;border:1px solid currentColor;width:180px;height:100px}
.switch{min-height:44px;justify-self:start;min-width:6rem;background:#7443dc;color:white;border-radius:24px}
#app{width:100%;min-width:0}
#error:empty{display:none}
`;

function preview(code: string) {
  const compiled = transform(code, { transforms: ['typescript', 'jsx', 'imports'], jsxRuntime: 'automatic', production: true }).code;
  const html = document.documentElement;
  const theme = html.dataset.hlTheme === 'light' ? 'light' : 'dark';
  // Never execute user edits in the docs origin. Only bundled modules are available.
  const script = runtime + '\nwindow.preview(function(require,exports){\n' + compiled + '\n});';
  return `<!doctype html><html lang="en" data-hl-theme="${theme}" style="font-size:${getComputedStyle(html).fontSize};color-scheme:${theme}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'">
<style>${forms}${table}${charts}${aiStyles}${frameCSS}</style>
<body><pre id="error" role="alert"></pre><div id="app"></div>
<script>
addEventListener('message', e => {
  if (e.source === parent && Number.isFinite(e.data) && e.data > 0)
    document.documentElement.style.setProperty('--frame', e.data + 'px');
});
</script>
<script>${script.replace(/<\/script/gi,'<\\/script')}</script></body></html>`;
}

function ExportProject({name, code}: {name: string; code: string}) {
  const deps: Record<string,string> = {react: '^19.0.0', 'react-dom':'^19.0.0', '@koiwu/react-hooklink':packageVersions.core};
  const ui = code.includes('react-hooklink-ui');
  if (ui) deps['@koiwu/react-hooklink-ui'] = packageVersions.ui;
  if (code.includes('react-hooklink-data') || ui) deps['@koiwu/react-hooklink-data'] = packageVersions.data;
  const files: Record<string,string> = {
    'index.tsx': `import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
${ui ? "import '@koiwu/react-hooklink-ui/forms.css';\nimport '@koiwu/react-hooklink-ui/table.css';\nimport '@koiwu/react-hooklink-ui/charts.css';" : ''}
createRoot(document.getElementById('root')!).render(<App/>);`,
    'App.tsx': "import * as React from 'react';\n" + code,
    'public/index.html':'<div id="root"></div>',
  };
  if (code.includes("'./sample'")) files['sample.ts'] = sample;
  // StackBlitz installs from npm, so an example of the AI package waits for its first release there.
  if (code.includes('react-hooklink-ai')) {
    if (!published.ai) return null;
    deps['@koiwu/react-hooklink-ai'] = packageVersions.ai;
    files['index.tsx'] = files['index.tsx']!.replace("import App from './App';", "import App from './App';\nimport '@koiwu/react-hooklink-ai/styles.css';");
  }
  return <form className="export-project" method="post" action="https://stackblitz.com/run" target="_blank" rel="noopener noreferrer">
    <input type="hidden" name="project[title]" value={'Hooklink · ' + name}/>
    <input type="hidden" name="project[description]" value="React and TypeScript example"/>
    <input type="hidden" name="project[template]" value="create-react-app"/>
    <input type="hidden" name="project[dependencies]" value={JSON.stringify(deps)}/>
    {Object.entries(files).map(([path, text]) => <input type="hidden" key={path} name={`project[files][${path}]`} value={text}/>)}
    <button type="submit" title="Send this example to StackBlitz in a new tab">Open in StackBlitz ↗</button>
  </form>;
}

// Keep the preview inside the pane even in WebViews that scale subframes independently.
function Preview({html}: {html: string}) {
  const frame = useRef<HTMLIFrameElement>(null);
  function size() {
    const node = frame.current;
    // An opaque frame can only receive a wildcard message. Send only the available width.
    node?.contentWindow?.postMessage(node.clientWidth, '*');
  }
  useEffect(() => {
    const observer = new ResizeObserver(size);
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);
  return <iframe sandbox="allow-scripts" referrerPolicy="no-referrer" title="Example preview" ref={frame} srcDoc={html} onLoad={size}/>;
}

export default function Editor({ name, source }: {name: string; source: string}) {
  const initial = useMemo(() => editable(source), [source]);
  const [code, setCode] = useState(initial);
  const [run, setRun] = useState({code: initial});
  const [auto, setAuto] = useState(true);
  const result = useMemo(() => {
    try { return { html: preview(run.code) }; }
    catch (e) { return { error: String(e) }; }
  }, [run]);
  useEffect(() => {
    if (auto && run.code !== code) {
      const id = setTimeout(() => setRun({code}), 500);
      return () => clearTimeout(id);
    }
  }, [auto, code, run]);
  return <>
    <div className="editor-bar">
      <button className="run" onClick={() => setRun({code})}>Run</button>
      <label><input type="checkbox" checked={auto} onChange={e => setAuto(e.target.checked)}/> Auto-run</label>
      <button onClick={() => {setCode(initial); setRun({code:initial});}}>Reset</button>
      <Copy label="Copy" value={code}/>
      <ExportProject name={name} code={code}/>
    </div>
    <div className="panes">
      <label>TypeScript · TSX
        <textarea aria-label="TypeScript example" autoCapitalize="off" spellCheck={false} autoCorrect="off" wrap="soft" value={code}
          onChange={e => setCode(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {e.preventDefault();setRun({code});} }}/>
      </label>
      <div>Preview
        {result.html ? <Preview html={result.html}/> : <pre role="alert">{result.error}</pre>}
      </div>
    </div>
    <p>Edits last until you close this editor. Copy your code to keep it. Storage and network access are restricted. Only “Open in StackBlitz” sends the edited example to StackBlitz.</p>
  </>;
}
