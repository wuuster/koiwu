import { imported } from '../imports.js';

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
    return {
      JSXOpeningElement(node) {
        const element = imported(context, node.name);
        if (element?.name !== 'StateSwitch' || !FORMS.includes(element.source)) return;
        const options = node.attributes.find((a) => a.type === 'JSXAttribute' && a.name.name === 'options');
        let list = options?.value?.type === 'JSXExpressionContainer' ? options.value.expression : undefined;
        while (list?.type === 'TSAsExpression' || list?.type === 'TSSatisfiesExpression') list = list.expression;
        if (list?.type !== 'ArrayExpression' || list.elements.some((e) => !e || e.type === 'SpreadElement')) return;
        const count = list.elements.length;
        if (count < MIN || count > MAX) context.report({ node: options, messageId: 'count', data: { min: MIN, max: MAX, count } });
      },
    };
  },
};
