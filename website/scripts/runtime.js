// Bundled only for the opaque, isolated example frame.
import * as React from 'react';
import * as jsx from 'react/jsx-runtime';
import { createRoot } from 'react-dom/client';
import * as core from '@koiwu/react-hooklink';
import * as forms from '@koiwu/react-hooklink-ui/forms';
import * as charts from '@koiwu/react-hooklink-ui/charts';
import * as table from '@koiwu/react-hooklink-ui/table';
import * as data from '@koiwu/react-hooklink-data';
import * as hooks from '@koiwu/react-hooklink-data/react';
import * as ai from '@koiwu/react-hooklink-ai';
import * as aiData from '@koiwu/react-hooklink-ai/data';
import * as sample from '../src/showcase/sample';

const modules = new Map(Object.entries({
  'react': React, 'react/jsx-runtime': jsx,
  '@koiwu/react-hooklink': core,
  '@koiwu/react-hooklink-ui/forms': forms,
  '@koiwu/react-hooklink-ui/table': table,
  '@koiwu/react-hooklink-ui/charts': charts,
  '@koiwu/react-hooklink-data': data,
  '@koiwu/react-hooklink-data/react': hooks,
  '@koiwu/react-hooklink-ai': ai,
  '@koiwu/react-hooklink-ai/data': aiData,
  './sample': sample,
}));
const report = err => {
  document.getElementById('error').textContent = err?.message ?? String(err);
};
window.addEventListener('error', e => report(e.error ?? e.message));
window.addEventListener('unhandledrejection', e => report(e.reason));
window.preview = code => {
  const exports = {};
  code(name => {
    if (!modules.has(name)) throw new Error('Preview cannot import ' + name);
    return modules.get(name);
  }, exports);
  if (!exports.default) throw new Error('Export a default React component to preview your changes.');
  createRoot(document.getElementById('app'), { onUncaughtError: report }).render(React.createElement(exports.default));
};
