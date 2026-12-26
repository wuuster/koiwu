import { importsOf } from '../imports.js';

// A useEffect that only sets state after a timeout, and clears the timeout on cleanup, is useDebounce written
// by hand. Hooklink's useDebounce is tested and smaller to review. Only an effect with dependencies counts, since
// a debounce starts over when one of them changes.
const isCall = (node, name) => node?.type === 'CallExpression' && ((node.callee.type === 'Identifier' && node.callee.name === name) || (node.callee.type === 'MemberExpression' && node.callee.property.name === name));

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

export default {
  meta: {
    type: 'suggestion',
    docs: { description: 'Use useDebounce instead of a hand-written timeout in useEffect', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#prefer-use-debounce' },
    schema: [],
    messages: {
      prefer: "This effect sets state after a timeout and clears it on the next change, which is what useDebounce from '@koiwu/react-hooklink' does: const debounced = useDebounce(value, delay).",
    },
  },
  create(context) {
    let useEffect = new Set();
    return {
      Program(program) {
        const react = importsOf(program).get('react');
        useEffect = new Set(['React.useEffect']);
        for (const [local, imported] of react?.locals ?? []) if (imported === 'useEffect') useEffect.add(local);
      },
      CallExpression(node) {
        const name = node.callee.type === 'Identifier' ? node.callee.name : node.callee.type === 'MemberExpression' && node.callee.object.type === 'Identifier' ? `${node.callee.object.name}.${node.callee.property.name}` : '';
        if (!useEffect.has(name)) return;
        const effect = node.arguments[0];
        if (!effect || (effect.type !== 'ArrowFunctionExpression' && effect.type !== 'FunctionExpression') || effect.body.type !== 'BlockStatement') return;
        // A debounce starts over when a value changes; a timeout with no dependencies runs once, which is not one.
        const deps = node.arguments[1];
        if (!deps || deps.type !== 'ArrayExpression' || deps.elements.length === 0) return;
        // And it passes on one of those values: setQuery(text) with [text]. A timed step such as
        // setCall((c) => ({ ...c, state: 'done' })) after [call.state] is not a debounce.
        const depNames = new Set();
        for (const el of deps.elements) {
          let root = el;
          while (root?.type === 'MemberExpression') root = root.object;
          if (root?.type === 'Identifier') depNames.add(root.name);
        }
        let timeoutSetsState = false;
        let clears = false;
        walk(effect.body, (n) => {
          if (isCall(n, 'setTimeout')) {
            const cb = n.arguments[0];
            walk(cb, (m) => {
              if (m.type !== 'CallExpression' || m.callee.type !== 'Identifier' || !/^set[A-Z]/.test(m.callee.name)) return;
              m.arguments.forEach((arg) => walk(arg, (a) => { if (a.type === 'Identifier' && depNames.has(a.name)) timeoutSetsState = true; }));
            });
          }
          if (n.type === 'ReturnStatement') walk(n.argument, (m) => { if (isCall(m, 'clearTimeout')) clears = true; });
        });
        if (timeoutSetsState && clears) context.report({ node, messageId: 'prefer' });
      },
    };
  },
};
