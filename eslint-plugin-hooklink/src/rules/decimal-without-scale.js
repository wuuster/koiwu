import { keyName, usesData } from '../imports.js';

// A decimal column with no scale has its scale guessed from the first rows, and later values with more places
// are invalid and left out of sums. Spec trap "decimal-without-scale" on ColumnSpec in @koiwu/react-hooklink-data.
const isDecimal = (node) => node && node.type === 'Literal' && node.value === 'decimal';

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Require a scale on every decimal column', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#decimal-without-scale' },
    schema: [],
    messages: {
      missing: 'This decimal column has no scale, so it is guessed from the first rows and later values with more places are left out of sums. Declare { type: "decimal", scale: N }.',
      shorthand: '"{{name}}: \'decimal\'" gives the column no scale, so it is guessed from the first rows and later values with more places are left out of sums. Write { type: "decimal", scale: N }.',
    },
  },
  create(context) {
    // `type: 'decimal'` means other things to other libraries, so only a file that imports the data engine is read,
    // and, in a file that doesn't, what it passes to openFile().
    let uses = false;
    const opened = (node) =>
      context.sourceCode.getAncestors(node).some((a) => a.type === 'CallExpression' && (a.callee.name === 'openFile' || a.callee.property?.name === 'openFile'));
    return {
      Program(program) {
        uses = usesData(program);
      },
      ObjectExpression(node) {
        if (!uses && !opened(node)) return;
        const props = node.properties;
        const type = props.find((p) => keyName(p) === 'type');
        if (type && isDecimal(type.value) && !props.some((p) => keyName(p) === 'scale' || p.type === 'SpreadElement')) {
          context.report({ node: type, messageId: 'missing' });
        }
      },
      // The shorthand form: columns: { amount: 'decimal' }.
      'Property > ObjectExpression'(node) {
        if ((!uses && !opened(node)) || keyName(node.parent) !== 'columns') return;
        for (const p of node.properties) {
          const name = keyName(p);
          if (name && name !== 'type' && isDecimal(p.value)) context.report({ node: p, messageId: 'shorthand', data: { name } });
        }
      },
    };
  },
};
