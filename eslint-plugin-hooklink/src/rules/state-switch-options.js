import { importsOf, localName } from '../imports.js';

// StateSwitch shows 2 to 7 states and throws a RangeError otherwise. Spec trap "state-switch-options". Only an
// options list written out in place can be counted; one built elsewhere is left alone.
const FORMS = ['@koiwu/react-hooklink-ui/forms'];
const MIN = 2;
const MAX = 7;

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Give StateSwitch 2 to 7 options', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#state-switch-options' },
    schema: [],
    messages: {
      count: 'StateSwitch shows {{min}} to {{max}} states and throws a RangeError with {{count}}. For more, use a Select or a RadioGroup.',
    },
  },
  create(context) {
    let name;
    return {
      Program(program) {
        name = localName(importsOf(program), FORMS, 'StateSwitch');
      },
      JSXOpeningElement(node) {
        if (!name || node.name.type !== 'JSXIdentifier' || node.name.name !== name) return;
        const options = node.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === 'options');
        const list = options?.value?.type === 'JSXExpressionContainer' ? options.value.expression : undefined;
        if (list?.type !== 'ArrayExpression' || list.elements.some((e) => !e || e.type === 'SpreadElement')) return;
        const count = list.elements.length;
        if (count < MIN || count > MAX) context.report({ node: options, messageId: 'count', data: { min: MIN, max: MAX, count } });
      },
    };
  },
};
