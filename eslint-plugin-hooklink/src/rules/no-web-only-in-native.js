import { isHooklink, specsFor } from '../spec.js';

// The spec's platforms.reactNative, from the React Native check (issue 22). Hooklink doesn't support React Native
// yet; this keeps an export that can't work there out of a native app.
const NATIVE_FILE = /\.(?:native|ios|android)\.[cm]?[jt]sx?$/;

// Two rules share this: web only is an error in the recommended preset, since it crashes or never works, and
// needs changes is a warning, since it can work with the change the note names.
export function nativeRule(status) {
  const webOnly = status === 'web-only';
  return {
  meta: {
    type: webOnly ? 'problem' : 'suggestion',
    docs: webOnly
      ? { description: 'Keep web-only Hooklink exports out of React Native code', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#no-web-only-in-native' }
      : { description: 'Warn on Hooklink exports that need changes to work in React Native', url: 'https://github.com/wuuster/koiwu/blob/master/eslint-plugin-hooklink/README.md#native-needs-changes' },
    schema: [],
    messages: {
      webOnly: '{{name}} from {{source}} is web only and doesn\'t work in React Native: {{note}}',
      needsChanges: '{{name}} from {{source}} needs changes to work in React Native: {{note}}',
    },
  },
  create(context) {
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
            if (rn?.status === status) context.report({ node: s, messageId: webOnly ? 'webOnly' : 'needsChanges', data: { name, source: node.source.value, note: rn.note ?? '' } });
          }
        }
      },
    };
  },
  };
}

export default nativeRule('web-only');
