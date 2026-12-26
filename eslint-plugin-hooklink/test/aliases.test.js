// The same mistakes written through a namespace import, a second name or a destructured name.
import { RuleTester } from 'eslint';
import { describe, it } from 'node:test';
import tseslint from 'typescript-eslint';
import plugin from '../src/index.js';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;
const tester = new RuleTester({ languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } });
const { rules } = plugin;

const core = '@koiwu/react-hooklink';
const specs = [
  {
    package: core,
    exports: [
      { name: 'useLocalStorage', import: core, client: true, platforms: { reactNative: { status: 'web-only', note: 'n' } } },
      { name: 'useOld', import: core, status: 'deprecated' },
    ],
  },
];
const settings = { hooklink: { specs } };

tester.run('inspector-in-production', rules['inspector-in-production'], {
  valid: [`import { inspector } from '${core}';\nconst tool = inspector;\nif (import.meta.env.DEV) tool.enable();`, "import { inspector } from './mine';\nconst tool = inspector;\ntool.enable();"],
  invalid: [
    `import { inspector } from '${core}';\nconst tool = inspector;\ntool.enable();`,
    `import { inspector } from '${core}';\nconst { enable: on } = inspector;\non();`,
    `import * as hooklink from '${core}';\nhooklink.inspector.enable();`,
  ].map((code) => ({ code, errors: [{ messageId: 'production' }] })),
});

tester.run('no-browser-only-in-ssr', rules['no-browser-only-in-ssr'], {
  valid: [{ code: `'use client';\nimport * as hooklink from '${core}';\nhooklink.useLocalStorage('a', 1);`, settings }],
  invalid: [
    `import 'server-only';\nimport * as hooklink from '${core}';\nhooklink.useLocalStorage('a', 1);`,
    `import 'server-only';\nimport { useLocalStorage } from '${core}';\nconst useStored = useLocalStorage;\nuseStored('a', 1);`,
  ].map((code) => ({ code, settings, errors: [{ messageId: 'server' }] })),
});

tester.run('no-web-only-in-native', rules['no-web-only-in-native'], {
  valid: [{ code: `import * as hooklink from '${core}';\nhooklink.useLocalStorage('a', 1);`, settings }],
  invalid: [{ code: `import { View } from 'react-native';\nimport * as hooklink from '${core}';\nhooklink.useLocalStorage('a', 1);`, settings, errors: [{ messageId: 'webOnly' }] }],
});

tester.run('no-deprecated', rules['no-deprecated'], {
  valid: [],
  invalid: [{ code: `import * as hooklink from '${core}';\nhooklink.useOld();`, settings, errors: [{ messageId: 'deprecatedBare' }] }],
});

tester.run('state-switch-options', rules['state-switch-options'], {
  valid: [],
  invalid: [
    { code: "import * as forms from '@koiwu/react-hooklink-ui/forms';\n<forms.StateSwitch label=\"x\" options={[]} />;", errors: [{ messageId: 'count' }] },
    { code: "import { StateSwitch } from '@koiwu/react-hooklink-ui/forms';\n<StateSwitch label=\"x\" options={['a'] as const} />;", errors: [{ messageId: 'count' }] },
  ],
});

tester.run('stream-live-region', rules['stream-live-region'], {
  valid: [],
  invalid: [{ code: "import * as ai from '@koiwu/react-hooklink-ai';\n<div aria-live=\"polite\"><ai.StreamingText text={t} /></div>;", errors: [{ messageId: 'component' }] }],
});
