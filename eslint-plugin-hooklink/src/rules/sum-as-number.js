import { importsOf } from '../imports.js';

// Sums and means come back from the data engine as exact text. Spec trap "sum-as-number".
const DATA = ['@koiwu/react-hooklink-data', '@koiwu/react-hooklink-data/react', '@koiwu/react-hooklink-data/engine', '@koiwu/react-hooklink-ai/data'];
const isSumOrMean = (node) => node?.type === 'MemberExpression' && !node.computed && node.property.type === 'Identifier' && (node.property.name === 'sum' || node.property.name === 'mean');
const unwrap = (node) => (node?.type === 'ChainExpression' ? node.expression : node);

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
    return {
      Program(program) {
        const imports = importsOf(program);
        uses = DATA.some((source) => imports.has(source));
      },
      CallExpression(node) {
        if (!uses || node.callee.type !== 'Identifier' || !['Number', 'parseFloat', 'parseInt'].includes(node.callee.name)) return;
        const arg = unwrap(node.arguments[0]);
        if (isSumOrMean(arg)) context.report({ node, messageId: 'rounded', data: { field: arg.property.name } });
      },
      UnaryExpression(node) {
        const arg = unwrap(node.argument);
        if (uses && node.operator === '+' && isSumOrMean(arg)) context.report({ node, messageId: 'rounded', data: { field: arg.property.name } });
      },
    };
  },
};
