import { importsOf, localName } from '../imports.js';

// inspector.enable() copies hook values, saved data included. Spec trap "inspector-in-production".
const DEV_CHECK = /import\.meta\.env\.DEV|process\.env\.NODE_ENV|__DEV__/;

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
        inspector = localName(importsOf(program), ['@koiwu/react-hooklink'], 'inspector');
      },
      CallExpression(node) {
        const callee = node.callee;
        if (!inspector || callee.type !== 'MemberExpression' || callee.object.type !== 'Identifier' || callee.object.name !== inspector) return;
        if (callee.property.type !== 'Identifier' || callee.property.name !== 'enable') return;
        for (const ancestor of source.getAncestors(node)) {
          const test = ancestor.type === 'IfStatement' || ancestor.type === 'ConditionalExpression' ? ancestor.test : ancestor.type === 'LogicalExpression' ? ancestor.left : null;
          if (test && DEV_CHECK.test(source.getText(test))) return;
        }
        context.report({ node, messageId: 'production' });
      },
    };
  },
};
