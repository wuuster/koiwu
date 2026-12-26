import { findVariable, keyName, usesData } from '../imports.js';

// Sums and means come back from the data engine as exact text. Spec trap "sum-as-number".
const FIELDS = ['sum', 'mean'];
const KEEPS_TEXT = ['toString', 'valueOf', 'trim', 'replace', 'replaceAll'];
const ARITHMETIC = ['*', '/', '-', '%', '**'];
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

    /**
     * 'sum' or 'mean' when the value of `node` is one: `x.sum` or `x['sum']`, also behind a fallback such as
     * `?? '0'`, a condition, a type assertion, `String()` or a method that keeps the text, and a name set from any
     * of these or destructured from `{ sum }`.
     */
    const fieldOf = (node, seen = new Set()) => {
      const of = (next) => fieldOf(next, seen);
      switch (node?.type) {
        case 'ChainExpression':
        case 'TSNonNullExpression':
        case 'TSAsExpression':
        case 'TSSatisfiesExpression':
        case 'TSTypeAssertion':
          return of(node.expression);
        case 'LogicalExpression':
          return node.operator === '&&' ? of(node.right) : (of(node.left) ?? of(node.right));
        case 'ConditionalExpression':
          return of(node.consequent) ?? of(node.alternate);
        case 'TemplateLiteral':
          return node.expressions.length === 1 ? of(node.expressions[0]) : undefined;
        case 'CallExpression': {
          const { callee } = node;
          if (callee.name === 'String') return of(node.arguments[0]);
          return KEEPS_TEXT.includes(callee.property?.name) ? of(callee.object) : undefined;
        }
        case 'MemberExpression':
          return memberField(node);
        case 'Identifier': {
          const variable = findVariable(context, node, node.name);
          const def = variable?.defs[0];
          if (!def || seen.has(variable)) return undefined;
          seen.add(variable);
          // const { sum } = stats, and const { sum: total = '0' } = stats.
          const property = def.name.parent?.type === 'AssignmentPattern' ? def.name.parent.parent : def.name.parent;
          if (property?.type === 'Property' && property.parent.type === 'ObjectPattern') return FIELDS.includes(keyName(property)) ? keyName(property) : undefined;
          return def.type === 'Variable' && def.parent.kind === 'const' && def.node.id.type === 'Identifier' ? of(def.node.init) : undefined;
        }
        default:
          return undefined;
      }
    };
    const check = (node, ...values) => {
      for (const value of uses ? values : []) {
        const field = fieldOf(value);
        if (field) return context.report({ node, messageId: 'rounded', data: { field } });
      }
    };

    return {
      Program(program) {
        uses = usesData(program);
      },
      CallExpression(node) {
        // Number(x), parseFloat(x), the same functions as Number.parseFloat(x), and Math.round(x) and the like.
        const { callee } = node;
        const owner = callee.type === 'MemberExpression' && !callee.computed ? callee.object.name : undefined;
        if (owner === 'Math') return check(node, ...node.arguments);
        const name = owner === 'Number' ? callee.property.name : callee.name;
        const converts = owner === 'Number' ? ['parseFloat', 'parseInt'] : ['Number', 'parseFloat', 'parseInt'];
        if (converts.includes(name)) check(node, node.arguments[0]);
      },
      UnaryExpression(node) {
        if (node.operator === '+' || node.operator === '-') check(node, node.argument);
      },
      // `+` joins text, so it is left alone; these turn the text into a number.
      BinaryExpression(node) {
        if (ARITHMETIC.includes(node.operator)) check(node, node.left, node.right);
      },
      AssignmentExpression(node) {
        if (ARITHMETIC.includes(node.operator.slice(0, -1))) check(node, node.right);
      },
    };
  },
};
