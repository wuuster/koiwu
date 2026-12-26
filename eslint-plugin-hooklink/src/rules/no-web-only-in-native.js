import { imported } from '../imports.js';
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
    // Uses through `import * as name`, looked up once the whole file is known to be native or not.
    const members = [];
    const use = (node) => {
      const found = imported(context, node);
      const object = imported(context, node.object);
      if (object?.name === '*' && found && isHooklink(found.source)) members.push({ node, ...found });
    };
    const report = (node, source, name) => {
      const rn = specsFor(context).find(source, name)?.platforms?.reactNative;
      if (rn?.status === status) context.report({ node, messageId: webOnly ? 'webOnly' : 'needsChanges', data: { name, source, note: rn.note ?? '' } });
    };
    return {
      ImportDeclaration(node) {
        if (node.source.value === 'react-native') native = true;
        if (isHooklink(node.source.value) && node.importKind !== 'type') imports.push(node);
      },
      MemberExpression: use,
      JSXMemberExpression: use,
      'Program:exit'() {
        if (!native) return;
        for (const node of imports) {
          for (const s of node.specifiers) {
            if (s.type === 'ImportSpecifier' && s.importKind !== 'type') report(s, node.source.value, s.imported.name ?? s.imported.value);
          }
        }
        for (const { node, source, name } of members) report(node, source, name);
      },
    };
  },
  };
}

export default nativeRule('web-only');
