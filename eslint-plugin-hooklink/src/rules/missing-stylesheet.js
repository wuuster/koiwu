import { importsOf } from '../imports.js';

// The ui components are unstyled without their stylesheet. Spec field "stylesheet" on every ui component.
// An app usually imports a stylesheet once, at its root: list those in settings.hooklink.stylesheets so files
// that only use the components aren't reported.
const SHEETS = {
  '@koiwu/react-hooklink-ui/forms': '@koiwu/react-hooklink-ui/forms.css',
  '@koiwu/react-hooklink-ui/table': '@koiwu/react-hooklink-ui/table.css',
  '@koiwu/react-hooklink-ui/charts': '@koiwu/react-hooklink-ui/charts.css',
  '@koiwu/react-hooklink-ai': '@koiwu/react-hooklink-ai/styles.css',
};

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Require the stylesheet of the Hooklink components a file uses', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#missing-stylesheet' },
    schema: [],
    messages: {
      missing: "Components from '{{entry}}' are unstyled without '{{sheet}}'. Import it here, or once at the app's root and list it in settings.hooklink.stylesheets.",
    },
  },
  create(context) {
    const listed = new Set(context.settings?.hooklink?.stylesheets ?? []);
    return {
      'Program:exit'(program) {
        const imports = importsOf(program);
        for (const [entry, sheet] of Object.entries(SHEETS)) {
          const used = imports.get(entry);
          // Only components need the stylesheet: a name like TextField, or the whole entry. Hooks, constants
          // such as MAX_WIDTH and type-only imports don't.
          const components = [...(used?.values.values() ?? [])].filter((name) => name === '*' || /^[A-Z][a-z]/.test(name));
          if (!components.length) continue;
          if (imports.has(sheet) || listed.has(sheet)) continue;
          context.report({ node: used.node, messageId: 'missing', data: { entry, sheet } });
        }
      },
    };
  },
};
