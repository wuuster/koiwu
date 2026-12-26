import { keyName, usesData } from '../imports.js';

// Sums and means come back from the data engine as exact text. Spec trap "sum-as-number".
const FIELDS = ['sum', 'mean'];
const unwrap = (node) => (node?.type === 'ChainExpression' ? node.expression : node);
const memberField = (node) => {
  if (node?.type !== 'MemberExpression') return undefined;
  const key = node.computed ? node.property.value : node.property.name;
  return FIELDS.includes(key) ? key : undefined;
};

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Show sums and means as the exact text the data engine returns', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#sum-as-number' },
    schema: [],
    messages: {
      rounded: 'The engine returns {{field}} as exact text. Turning it into a JavaScript number rounds it: show the text.',
    },
  },
  create(context) {
    let uses = false;

    /** 'sum' or 'mean' when `node` reads one: `x.sum`, `x['sum']`, or a name destructured from `{ sum }`. */
    const fieldOf = (node) => {
      const target = unwrap(node);
      if (memberField(target)) return memberField(target);
      if (target?.type !== 'Identifier') return undefined;
      for (let scope = context.sourceCode.getScope(target); scope; scope = scope.upper) {
        const variable = scope.set.get(target.name);
        if (!variable) continue;
        const property = variable.defs[0]?.name.parent;
        const key = property?.type === 'Property' && property.parent.type === 'ObjectPattern' ? keyName(property) : undefined;
        return FIELDS.includes(key) ? key : undefined;
      }
      return undefined;
    };
    const check = (node, value) => {
      const field = uses && fieldOf(value);
      if (field) context.report({ node, messageId: 'rounded', data: { field } });
    };

    return {
      Program(program) {
        uses = usesData(program);
      },
      CallExpression(node) {
        // Number(x), parseFloat(x), and the same functions as Number.parseFloat(x) and Number.parseInt(x).
        const { callee } = node;
        const name = callee.type === 'MemberExpression' && callee.object.name === 'Number' && !callee.computed ? callee.property.name : callee.name;
        const converts = callee.type === 'Identifier' ? ['Number', 'parseFloat', 'parseInt'] : ['parseFloat', 'parseInt'];
        if (converts.includes(name)) check(node, node.arguments[0]);
      },
      UnaryExpression(node) {
        if (node.operator === '+' || node.operator === '-') check(node, node.argument);
      },
      // `+` joins text, so it is left alone; these turn the text into a number.
      BinaryExpression(node) {
        if (!['*', '/', '-', '%', '**'].includes(node.operator)) return;
        check(node, fieldOf(node.left) ? node.left : node.right);
      },
    };
  },
};
