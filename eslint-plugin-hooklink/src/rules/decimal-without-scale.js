import { findVariable, keyName, usesData } from '../imports.js';

// A decimal column with no scale has its scale guessed from the first rows, and later values with more places
// are invalid and left out of sums. Spec trap "decimal-without-scale" on ColumnSpec in @koiwu/react-hooklink-data.
// `'decimal' as const`, `'decimal' satisfies ColumnType` and `` `decimal` `` are the same string.
const isDecimal = (node) => {
  if (node?.type === 'TSAsExpression' || node?.type === 'TSSatisfiesExpression') return isDecimal(node.expression);
  if (node?.type === 'TemplateLiteral') return node.expressions.length === 0 && node.quasis[0].value.cooked === 'decimal';
  return node?.type === 'Literal' && node.value === 'decimal';
};
const COLUMN_NAME = /columns?/i;
const COLUMN_TYPE = /\bColumn(?:Spec|Type)\b/;

/** The keys an object literal surely has, and whether a spread of some value could add more. */
function keysOf(node, keys = new Set()) {
  let unknown = false;
  for (const p of node.properties) {
    if (p.type !== 'SpreadElement') keys.add(keyName(p));
    else if (p.argument.type === 'ObjectExpression') unknown = keysOf(p.argument, keys).unknown || unknown;
    else unknown = true;
  }
  return { keys, unknown };
}

// `source.setColumnType!(…)` is a call of setColumnType too: it is optional on a data source.
const isCall = (node, name) => {
  if (node.type !== 'CallExpression') return false;
  const callee = node.callee.type === 'TSNonNullExpression' ? node.callee.expression : node.callee;
  return callee.name === name || callee.property?.name === name;
};

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Require a scale on every decimal column', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#decimal-without-scale' },
    schema: [],
    messages: {
      missing: 'This decimal column has no scale, so it is guessed from the first rows and later values with more places are left out of sums. Declare { type: "decimal", scale: N }.',
      shorthand: '"{{name}}: \'decimal\'" gives the column no scale, so it is guessed from the first rows and later values with more places are left out of sums. Write { type: "decimal", scale: N }.',
      bare: 'setColumnType(…, \'decimal\') gives the column no scale, so it is guessed from the first rows and later values with more places are left out of sums. Pass { type: "decimal", scale: N }.',
    },
  },
  create(context) {
    // `type: 'decimal'` means other things to other libraries and to the app's own objects, so an object is read
    // only where it declares a column, and only in a file that imports the data engine or passes it to openFile().
    let uses = false;

    /** Whether `node` sits where a column is declared, followed through the variables that hold it. */
    const declaresColumn = (node, seen = new Set()) => {
      let child = node;
      for (let p = node.parent; p; child = p, p = p.parent) {
        if (p.type === 'Property' && p.value === child && keyName(p) === 'columns') return true;
        if (isCall(p, 'openFile') || isCall(p, 'setColumnType')) return true;
        if ((p.type === 'TSSatisfiesExpression' || p.type === 'TSAsExpression') && COLUMN_TYPE.test(context.sourceCode.getText(p.typeAnnotation))) return true;
        if (p.type !== 'VariableDeclarator' || p.id.type !== 'Identifier') continue;
        if (COLUMN_NAME.test(p.id.name)) return true;
        if (p.id.typeAnnotation && COLUMN_TYPE.test(context.sourceCode.getText(p.id.typeAnnotation))) return true;
        const variable = findVariable(context, p, p.id.name);
        if (!variable || seen.has(variable)) return false;
        seen.add(variable);
        return variable.references.some((r) => r.identifier !== p.id && declaresColumn(r.identifier, seen));
      }
      return false;
    };
    const opened = (node) => context.sourceCode.getAncestors(node).some((a) => isCall(a, 'openFile'));
    const reads = (node) => uses || opened(node);

    return {
      Program(program) {
        uses = usesData(program);
      },
      'ObjectExpression:exit'(node) {
        const type = node.properties.find((p) => keyName(p) === 'type');
        if (!type || !isDecimal(type.value) || !reads(node) || !declaresColumn(node)) return;
        const { keys, unknown } = keysOf(node);
        if (!unknown && !keys.has('scale')) context.report({ node: type, messageId: 'missing' });
      },
      CallExpression(node) {
        const spec = node.arguments[1];
        if (spec && isDecimal(spec) && isCall(node, 'setColumnType') && reads(node)) context.report({ node: spec, messageId: 'bare' });
      },
      // The shorthand form: columns: { amount: 'decimal' }, or a variable that holds the columns.
      'Property:exit'(node) {
        const name = keyName(node);
        if (!name || name === 'type' || !isDecimal(node.value) || node.parent.type !== 'ObjectExpression' || !reads(node)) return;
        const object = node.parent;
        const holder = object.parent;
        const columns = holder.type === 'Property' ? keyName(holder) === 'columns' : declaresColumn(object);
        if (columns) context.report({ node, messageId: 'shorthand', data: { name } });
      },
    };
  },
};
