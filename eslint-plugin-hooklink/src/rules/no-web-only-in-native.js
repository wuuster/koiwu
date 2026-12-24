import { isHooklink, specsFor } from '../spec.js';

// The spec's platforms.reactNative, from the React Native check (issue 22). Hooklink doesn't support React Native
// yet; this keeps an export that can't work there out of a native app.
const NATIVE_FILE = /\.(?:native|ios|android)\.[cm]?[jt]sx?$/;

export default {
  meta: {
    type: 'problem',
    docs: { description: 'Keep web-only Hooklink exports out of React Native code', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#no-web-only-in-native' },
    schema: [{ type: 'object', properties: { needsChanges: { type: 'boolean' } }, additionalProperties: false }],
    messages: {
      webOnly: '{{name}} from {{source}} is web only and doesn\'t work in React Native: {{note}}',
      needsChanges: '{{name}} from {{source}} needs changes to work in React Native: {{note}}',
    },
  },
  create(context) {
    const reportChanges = context.options[0]?.needsChanges ?? true;
    const filename = context.filename ?? '';
    let native = context.settings?.hooklink?.platform === 'react-native' || NATIVE_FILE.test(filename);
    const imports = [];
    return {
      ImportDeclaration(node) {
        if (node.source.value === 'react-native') native = true;
        if (isHooklink(node.source.value) && node.importKind !== 'type') imports.push(node);
      },
      'Program:exit'() {
        if (!native) return;
        const spec = specsFor(context);
        for (const node of imports) {
          for (const s of node.specifiers) {
            if (s.type !== 'ImportSpecifier' || s.importKind === 'type') continue;
            const name = s.imported.name ?? s.imported.value;
            const rn = spec.find(node.source.value, name)?.platforms?.reactNative;
            if (rn?.status === 'web-only') context.report({ node: s, messageId: 'webOnly', data: { name, source: node.source.value, note: rn.note ?? '' } });
            else if (rn?.status === 'needs-changes' && reportChanges) context.report({ node: s, messageId: 'needsChanges', data: { name, source: node.source.value, note: rn.note ?? '' } });
          }
        }
      },
    };
  },
};
