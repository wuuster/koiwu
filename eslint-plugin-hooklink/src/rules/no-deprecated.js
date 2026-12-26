import { imported } from '../imports.js';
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
    const report = (node, source, name) => {
      const found = specsFor(context).find(source, name);
      if (found?.status !== 'deprecated') return;
      const removed = found.deprecated?.removedIn ? ` and goes away in ${found.deprecated.removedIn}` : '';
      const use = found.deprecated?.use;
      context.report({ node, messageId: use ? 'deprecated' : 'deprecatedBare', data: { name, source, removed, use } });
    };
    // A use through `import * as name`.
    const use = (node) => {
      const found = imported(context, node);
      if (imported(context, node.object)?.name === '*' && found && isHooklink(found.source)) report(node, found.source, found.name);
    };
    return {
      ImportDeclaration(node) {
        if (!isHooklink(node.source.value)) return;
        for (const s of node.specifiers) if (s.type === 'ImportSpecifier') report(s, node.source.value, s.imported.name ?? s.imported.value);
      },
      MemberExpression: use,
      JSXMemberExpression: use,
    };
  },
};
