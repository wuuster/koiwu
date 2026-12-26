import { importsOf } from '../imports.js';
import { specsFor } from '../spec.js';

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
    const specs = specsFor(context);
    // Only components need the stylesheet, as the installed spec says. Without a spec, a name like TextField counts,
    // or the whole entry, but not hooks, constants such as MAX_WIDTH, or a component's props type.
    const isComponent = (entry, name) => {
      if (name === '*') return true;
      const known = specs.find(entry, name);
      return known ? known.kind === 'component' : /^[A-Z][a-z]/.test(name) && !name.endsWith('Props');
    };
    return {
      'Program:exit'(program) {
        const imports = importsOf(program);
        for (const [entry, sheet] of Object.entries(SHEETS)) {
          const used = imports.get(entry);
          if (![...(used?.values.values() ?? [])].some((name) => isComponent(entry, name))) continue;
          if (imports.has(sheet) || listed.has(sheet)) continue;
          context.report({ node: used.node, messageId: 'missing', data: { entry, sheet } });
        }
      },
    };
  },
};
