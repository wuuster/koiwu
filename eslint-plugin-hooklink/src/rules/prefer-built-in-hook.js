import { specsFor } from '../spec.js';

// Hand-written code that a Hooklink hook already does. Each pattern has an id; the installed spec says which
// export replaces it (its `replaces` field), so the rule suggests only hooks the project's version has. A
// debounce has its own rule, prefer-use-debounce.
const PATTERNS = {
  'interval-effect': 'This effect starts an interval and clears it on cleanup',
  'event-listener-effect': 'This effect adds a listener to window or document and removes it on cleanup',
  'match-media-effect': 'This reads window.matchMedia and keeps it in state',
  'local-storage-state': 'This keeps state in localStorage by hand',
};

function walk(node, visit) {
  if (!node || typeof node.type !== 'string') return;
  visit(node);
  for (const key of Object.keys(node)) {
    if (key === 'parent') continue;
    const value = node[key];
    if (Array.isArray(value)) value.forEach((child) => walk(child, visit));
    else if (value && typeof value.type === 'string') walk(value, visit);
  }
}

const calls = (node, name) => {
  let found = false;
  walk(node, (n) => {
    if (n.type !== 'CallExpression') return;
    const c = n.callee;
    if ((c.type === 'Identifier' && c.name === name) || (c.type === 'MemberExpression' && !c.computed && c.property.name === name)) found = true;
  });
  return found;
};
const onGlobal = (node, method) => {
  let found = false;
  walk(node, (n) => {
    if (n.type !== 'CallExpression' || n.callee.type !== 'MemberExpression' || n.callee.property.name !== method) return;
    const obj = n.callee.object;
    if (obj.type === 'Identifier' && ['window', 'document', 'globalThis'].includes(obj.name)) found = true;
  });
  return found;
};
const cleanupOf = (fn) => {
  let cleanup = null;
  walk(fn.body, (n) => {
    if (n.type === 'ReturnStatement' && n.argument && !cleanup) cleanup = n.argument;
  });
  return cleanup;
};
const reads = (node, object, method) => {
  let found = false;
  walk(node, (n) => {
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && n.callee.property.name === method) {
      let o = n.callee.object;
      if (o.type === 'MemberExpression' && o.object.type === 'Identifier' && o.object.name === 'window') o = o.property;
      if (o.type === 'Identifier' && o.name === object) found = true;
    }
  });
  return found;
};

export default {
  meta: {
    type: 'suggestion',
    docs: { description: 'Use the Hooklink hook for code it already covers', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#prefer-built-in-hook' },
    schema: [],
    messages: {
      prefer: "{{what}}, which {{hook}} from '{{source}}' does: {{summary}}",
    },
  },
  create(context) {
    const reactNames = new Map();
    const suggest = (node, id) => {
      const hook = specsFor(context).replacing(id);
      if (!hook) return;
      context.report({ node, messageId: 'prefer', data: { what: PATTERNS[id], hook: hook.name, source: hook.import, summary: hook.summary ?? hook.signature } });
    };
    const isReact = (node, name) =>
      (node.callee.type === 'Identifier' && reactNames.get(node.callee.name) === name) ||
      (node.callee.type === 'MemberExpression' && node.callee.object.type === 'Identifier' && node.callee.object.name === 'React' && node.callee.property.name === name);
    return {
      ImportDeclaration(node) {
        if (node.source.value !== 'react') return;
        for (const s of node.specifiers) if (s.type === 'ImportSpecifier') reactNames.set(s.local.name, s.imported.name);
      },
      CallExpression(node) {
        const fn = node.arguments[0];
        if (isReact(node, 'useEffect') && fn && (fn.type === 'ArrowFunctionExpression' || fn.type === 'FunctionExpression')) {
          const cleanup = cleanupOf(fn);
          if (calls(fn.body, 'setInterval') && cleanup && calls(cleanup, 'clearInterval')) return suggest(node, 'interval-effect');
          if (onGlobal(fn.body, 'addEventListener') && cleanup && onGlobal(cleanup, 'removeEventListener')) {
            if (reads(fn.body, 'window', 'matchMedia')) return suggest(node, 'match-media-effect');
            return suggest(node, 'event-listener-effect');
          }
          if (reads(fn.body, 'window', 'matchMedia') || calls(fn.body, 'matchMedia')) return suggest(node, 'match-media-effect');
          if (reads(fn.body, 'localStorage', 'setItem')) return suggest(node, 'local-storage-state');
        }
        if (isReact(node, 'useState') && fn && reads(fn, 'localStorage', 'getItem')) return suggest(node, 'local-storage-state');
      },
    };
  },
};
