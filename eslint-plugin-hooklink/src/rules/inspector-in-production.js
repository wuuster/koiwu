import { importsOf, localName } from '../imports.js';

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

/** Whether `test` turning out `truth` means this is a development build. Anything not understood means no. */
function impliesDev(test, truth) {
  if (test.type === 'UnaryExpression' && test.operator === '!') return impliesDev(test.argument, !truth);
  if (test.type === 'LogicalExpression' && (test.operator === '&&' || test.operator === '||')) {
    const sides = [impliesDev(test.left, truth), impliesDev(test.right, truth)];
    // `a && b` true means both are true; `a || b` false means both are false. Otherwise it could be either.
    return (test.operator === '&&') === truth ? sides.some(Boolean) : sides.every(Boolean);
  }
  if (test.type === 'BinaryExpression' && /^[!=]==?$/.test(test.operator)) {
    const [name, value] = test.left.type === 'Literal' ? [test.right, test.left.value] : [test.left, test.right.value];
    if (!['process.env.NODE_ENV', 'import.meta.env.MODE'].includes(dotted(name)) || typeof value !== 'string') return false;
    const equal = (test.operator[0] === '=') === truth;
    return value === 'production' ? !equal : equal;
  }
  const name = dotted(test);
  if (name === '__DEV__' || name === 'import.meta.env.DEV') return truth;
  if (name === 'import.meta.env.PROD') return !truth;
  return false;
}

/** Whether `child` of `parent` only runs in a development build. */
function guards(parent, child) {
  if (parent.type === 'IfStatement' || parent.type === 'ConditionalExpression') {
    if (child === parent.consequent) return impliesDev(parent.test, true);
    return child === parent.alternate && impliesDev(parent.test, false);
  }
  if (parent.type === 'LogicalExpression' && child === parent.right) return impliesDev(parent.left, parent.operator === '&&');
  // After `if (!import.meta.env.DEV) return;`, the rest of the block is development only.
  if (parent.type === 'BlockStatement' || parent.type === 'Program') {
    return parent.body.slice(0, parent.body.indexOf(child)).some((s) => {
      const last = s.type === 'IfStatement' && !s.alternate && (s.consequent.type === 'BlockStatement' ? s.consequent.body.at(-1) : s.consequent);
      return (last?.type === 'ReturnStatement' || last?.type === 'ThrowStatement') && impliesDev(s.test, false);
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
    let inspector;
    const source = context.sourceCode;
    return {
      Program(program) {
        inspector = localName(importsOf(program), SOURCES, 'inspector');
      },
      CallExpression(node) {
        const callee = node.callee;
        if (!inspector || callee.type !== 'MemberExpression' || callee.object.type !== 'Identifier' || callee.object.name !== inspector) return;
        if (callee.property.type !== 'Identifier' || callee.property.name !== 'enable') return;
        const path = [...source.getAncestors(node), node];
        if (path.some((child, i) => i > 0 && guards(path[i - 1], child))) return;
        context.report({ node, messageId: 'production' });
      },
    };
  },
};
