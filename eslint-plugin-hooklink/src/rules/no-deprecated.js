import { isHooklink, specsFor } from '../spec.js';

// The spec marks a deprecated export with status: 'deprecated' and what to use instead. Under the stability
// promise a deprecated export keeps working until the next major version, so this is a warning, not an error.
export default {
  meta: {
    type: 'suggestion',
    docs: { description: 'Warn on Hooklink exports the spec marks as deprecated', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#no-deprecated' },
    schema: [],
    messages: {
      deprecated: '{{name}} from {{source}} is deprecated{{removed}}. Use {{use}} instead.',
      deprecatedBare: '{{name}} from {{source}} is deprecated{{removed}}.',
    },
  },
  create(context) {
    return {
      ImportDeclaration(node) {
        if (!isHooklink(node.source.value)) return;
        const spec = specsFor(context);
        for (const s of node.specifiers) {
          if (s.type !== 'ImportSpecifier') continue;
          const name = s.imported.name ?? s.imported.value;
          const found = spec.find(node.source.value, name);
          if (found?.status !== 'deprecated') continue;
          const removed = found.deprecated?.removedIn ? ` and goes away in ${found.deprecated.removedIn}` : '';
          const use = found.deprecated?.use;
          context.report({ node: s, messageId: use ? 'deprecated' : 'deprecatedBare', data: { name, source: node.source.value, removed, use } });
        }
      },
    };
  },
};
