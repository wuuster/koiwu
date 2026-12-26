import { findVariable, imported } from '../imports.js';

// inspector.enable() copies hook values, saved data included. Spec trap "inspector-in-production".
const SOURCES = ['@koiwu/react-hooklink', '@koiwu/react-hooklink/inspector'];

const dotted = (node) => {
  if (node.type === 'Identifier') return node.name;
  if (node.type === 'MetaProperty') return `${node.meta.name}.${node.property.name}`;
  if (node.type === 'ChainExpression') return dotted(node.expression);
  if (node.type !== 'MemberExpression') return '';
  const key = node.computed ? node.property.value : node.property.name;
  return `${dotted(node.object)}.${key}`;
};

/** What a `const` named by `node` was set to, so that `const isDev = import.meta.env.DEV` can be followed. */
function constantValue(context, node) {
  if (node.type !== 'Identifier') return undefined;
  const def = findVariable(context, node, node.name)?.defs[0];
  return def?.type === 'Variable' && def.parent.kind === 'const' && def.node.id.type === 'Identifier' ? def.node.init : undefined;
}

/** Whether `test` turning out `truth` means this is a development build. Anything not understood means no. */
function impliesDev(context, test, truth, constants = new Map()) {
  const implies = (node, value) => impliesDev(context, node, value, constants);
  if (test.type === 'UnaryExpression' && test.operator === '!') return implies(test.argument, !truth);
  if (test.type === 'LogicalExpression' && (test.operator === '&&' || test.operator === '||')) {
    const sides = [implies(test.left, truth), implies(test.right, truth)];
    // `a && b` true means both are true; `a || b` false means both are false. Otherwise it could be either.
    return (test.operator === '&&') === truth ? sides.some(Boolean) : sides.every(Boolean);
  }
  if (test.type === 'BinaryExpression' && /^[!=]==?$/.test(test.operator)) {
    const [name, value] = test.left.type === 'Literal' ? [test.right, test.left.value] : [test.left, test.right.value];
    const equal = (test.operator[0] === '=') === truth;
    // `import.meta.env.DEV === false` is `!import.meta.env.DEV`.
    if (typeof value === 'boolean') return implies(name, equal === value);
    if (!['process.env.NODE_ENV', 'import.meta.env.MODE'].includes(dotted(name)) || typeof value !== 'string') return false;
    return value === 'production' ? !equal : equal;
  }
  const name = dotted(test);
  if (name === '__DEV__' || name === 'import.meta.env.DEV') return truth;
  if (name === 'import.meta.env.PROD') return !truth;
  const value = constantValue(context, test);
  if (!value) return false;
  // Each constant is worked out once each way, which also stops at `const a = b, b = a`.
  if (!constants.has(value)) constants.set(value, {});
  const known = constants.get(value);
  if (!(truth in known)) {
    known[truth] = false;
    known[truth] = implies(value, truth);
  }
  return known[truth];
}

/** Whether `child` of `parent` only runs in a development build. */
function guards(context, parent, child) {
  if (parent.type === 'IfStatement' || parent.type === 'ConditionalExpression') {
    if (child === parent.consequent) return impliesDev(context, parent.test, true);
    return child === parent.alternate && impliesDev(context, parent.test, false);
  }
  if (parent.type === 'LogicalExpression' && child === parent.right) return impliesDev(context, parent.left, parent.operator === '&&');
  // After `if (!import.meta.env.DEV) return;`, the rest of the block is development only.
  if (parent.type === 'BlockStatement' || parent.type === 'Program') {
    return parent.body.slice(0, parent.body.indexOf(child)).some((s) => {
      const last = s.type === 'IfStatement' && !s.alternate && (s.consequent.type === 'BlockStatement' ? s.consequent.body.at(-1) : s.consequent);
      return (last?.type === 'ReturnStatement' || last?.type === 'ThrowStatement') && impliesDev(context, s.test, false);
    });
  }
  return false;
}

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Keep inspector.enable() behind a development-only check', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#inspector-in-production' },
    schema: [],
    messages: {
      production: 'inspector.enable() copies hook values, cookies and saved data included. Put it behind a check your bundler removes from production, such as if (import.meta.env.DEV).',
    },
  },
  create(context) {
    const source = context.sourceCode;
    return {
      CallExpression(node) {
        // However it is reached: inspector.enable(), an alias of inspector, or a namespace import.
        const called = imported(context, node.callee);
        if (called?.name !== 'inspector.enable' || !SOURCES.includes(called.source)) return;
        const path = [...source.getAncestors(node), node];
        if (path.some((child, i) => i > 0 && guards(context, path[i - 1], child))) return;
        context.report({ node, messageId: 'production' });
      },
    };
  },
};
