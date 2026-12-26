// The rules that read the installed specs. Most cases use a small spec in the settings; the last group reads the
// repository's own specs from node_modules, as a project would.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { Linter, RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import plugin from '../src/index.js';

RuleTester.describe = describe;
RuleTester.it = it;
RuleTester.itOnly = it.only;

const specs = [
  {
    specVersion: 1,
    package: '@koiwu/react-hooklink',
    version: '1.6.0',
    entries: ['@koiwu/react-hooklink', '@koiwu/react-hooklink/useLocalStorage'],
    exports: [
      { name: 'useDebounce', kind: 'hook', import: '@koiwu/react-hooklink', status: 'stable', signature: 'x', client: true, replaces: ['debounce-effect'], platforms: { reactNative: { status: 'works' } } },
      { name: 'useWindowSize', kind: 'hook', import: '@koiwu/react-hooklink', status: 'stable', signature: 'x', client: true, platforms: { reactNative: { status: 'needs-changes', note: 'Use useWindowDimensions.' } } },
      { name: 'useLocalStorage', kind: 'hook', import: '@koiwu/react-hooklink', entry: '@koiwu/react-hooklink/useLocalStorage', status: 'stable', signature: 'x', client: true, summary: 'State saved in localStorage.', replaces: ['local-storage-state'], platforms: { reactNative: { status: 'web-only', note: 'There is no localStorage.' } } },
      { name: 'useInterval', kind: 'hook', import: '@koiwu/react-hooklink', status: 'stable', signature: 'x', client: true, summary: 'Calls a function on an interval.', replaces: ['interval-effect'] },
      { name: 'useEventListener', kind: 'hook', import: '@koiwu/react-hooklink', status: 'stable', signature: 'x', client: true, summary: 'Adds an event listener.', replaces: ['event-listener-effect'] },
      { name: 'useOldThing', kind: 'hook', import: '@koiwu/react-hooklink', status: 'deprecated', signature: 'x', client: true, deprecated: { use: 'useNewThing', removedIn: '2.0.0' } },
      { name: 'createStrictContext', kind: 'function', import: '@koiwu/react-hooklink', status: 'stable', signature: 'x' },
    ],
  },
  {
    specVersion: 1,
    package: '@koiwu/react-hooklink-ui',
    version: '0.3.0',
    entries: ['@koiwu/react-hooklink-ui/forms', '@koiwu/react-hooklink-ui/forms.css'],
    exports: [{ name: 'TextField', kind: 'component', import: '@koiwu/react-hooklink-ui/forms', status: 'stable', signature: 'x', platforms: { reactNative: { status: 'web-only', note: 'Renders HTML elements.' } } }],
  },
];
const settings = { hooklink: { specs } };
const tester = new RuleTester({ settings, languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } });
const { rules } = plugin;

tester.run('no-web-only-in-native', rules['no-web-only-in-native'], {
  valid: [
    "import { useLocalStorage } from '@koiwu/react-hooklink';",
    "import { View } from 'react-native';\nimport { useDebounce } from '@koiwu/react-hooklink';",
    "import { View } from 'react-native';\nimport { useWindowSize } from '@koiwu/react-hooklink';",
    "import { View } from 'react-native';\nimport type { TextField } from '@koiwu/react-hooklink-ui/forms';",
  ],
  invalid: [
    { code: "import { View } from 'react-native';\nimport { useLocalStorage } from '@koiwu/react-hooklink';", errors: [{ messageId: 'webOnly' }] },
    { code: "import { View } from 'react-native';\nimport { useLocalStorage } from '@koiwu/react-hooklink/useLocalStorage';", errors: [{ messageId: 'webOnly' }] },
    { code: "import { TextField } from '@koiwu/react-hooklink-ui/forms';", settings: { hooklink: { specs, platform: 'react-native' } }, errors: [{ messageId: 'webOnly' }] },
  ],
});

tester.run('native-needs-changes', rules['native-needs-changes'], {
  valid: ["import { View } from 'react-native';\nimport { useLocalStorage, useDebounce } from '@koiwu/react-hooklink';", "import { useWindowSize } from '@koiwu/react-hooklink';"],
  invalid: [{ code: "import { useWindowSize } from '@koiwu/react-hooklink';", filename: 'Screen.native.tsx', errors: [{ message: 'useWindowSize from @koiwu/react-hooklink needs changes to work in React Native: Use useWindowDimensions.' }] }],
});

tester.run('no-browser-only-in-ssr', rules['no-browser-only-in-ssr'], {
  valid: [
    { code: "'use client';\nimport { useDebounce } from '@koiwu/react-hooklink';\nexport default function Page() { useDebounce(1, 2); }", filename: 'app/page.tsx' },
    { code: "import { useDebounce } from '@koiwu/react-hooklink';\nexport function Search() { useDebounce(1, 2); }", filename: 'src/Search.tsx' },
    { code: "import { createStrictContext } from '@koiwu/react-hooklink';\nexport default function Page() { createStrictContext('x'); }", filename: 'app/page.tsx' },
    { code: "import { TextField } from '@koiwu/react-hooklink-ui/forms';\nexport default function Page() { return <TextField name='a' label='A' />; }", filename: 'app/page.tsx' },
  ],
  invalid: [
    { code: "import { useDebounce } from '@koiwu/react-hooklink';\nexport default function Page() { useDebounce(1, 2); }", filename: 'app/orders/page.tsx', errors: [{ messageId: 'server' }] },
    { code: "import 'server-only';\nimport { useInterval as tick } from '@koiwu/react-hooklink';\nexport function Clock() { tick(() => {}, 1000); }", filename: 'src/Clock.tsx', errors: [{ messageId: 'server' }] },
    { code: "import { useDebounce } from '@koiwu/react-hooklink';\nuseDebounce(1, 2);", filename: 'src/x.ts', settings: { hooklink: { specs, serverComponents: true } }, errors: [{ messageId: 'server' }] },
  ],
});

tester.run('no-deep-import', rules['no-deep-import'], {
  valid: [
    "import { useDebounce } from '@koiwu/react-hooklink';",
    "import '@koiwu/react-hooklink-ui/forms.css';",
    "import pkg from '@koiwu/react-hooklink/package.json';",
    "import { x } from '@koiwu/react-hooklink-data/engine';",
    "import { x } from 'some-other-package/dist/x.js';",
    "import css from '@koiwu/react-hooklink-ui/forms.css?raw';",
    "import { useLocalStorage } from '@koiwu/react-hooklink/useLocalStorage';",
  ],
  invalid: [
    {
      code: "import { useDebounce } from '@koiwu/react-hooklink/useDebounc';",
      errors: [{ message: "'@koiwu/react-hooklink/useDebounc' is not a public entry point of @koiwu/react-hooklink, so it can break in any release. Import from @koiwu/react-hooklink, or a path that loads one export, such as @koiwu/react-hooklink/useLocalStorage." }],
    },
    { code: "import { useDebounce } from '@koiwu/react-hooklink/dist/index.js';", errors: [{ messageId: 'deep' }] },
    { code: "import { TextField } from '@koiwu/react-hooklink-ui/src/forms/text';", errors: [{ messageId: 'deep' }] },
    { code: "export * from '@koiwu/react-hooklink-ui/table';", errors: [{ messageId: 'deep' }] },
    { code: "const m = import('@koiwu/react-hooklink-data/dist/worker.js');", errors: [{ messageId: 'internal' }] },
  ],
});

tester.run('no-deprecated', rules['no-deprecated'], {
  valid: ["import { useDebounce } from '@koiwu/react-hooklink';"],
  invalid: [{ code: "import { useOldThing } from '@koiwu/react-hooklink';", errors: [{ message: 'useOldThing from @koiwu/react-hooklink is deprecated and goes away in 2.0.0. Use useNewThing instead.' }] }],
});

tester.run('prefer-built-in-hook', rules['prefer-built-in-hook'], {
  valid: [
    "import { useEffect } from 'react';\nuseEffect(() => { const id = setInterval(tick, 1000); }, []);",
    "import { useEffect } from 'react';\nuseEffect(() => { el.addEventListener('click', f); return () => el.removeEventListener('click', f); }, []);",
    { code: "import { useEffect } from 'react';\nuseEffect(() => { const id = setInterval(tick, 1000); return () => clearInterval(id); }, []);", settings: { hooklink: { specs: [] } } },
  ],
  invalid: [
    { code: "import { useEffect } from 'react';\nuseEffect(() => { const id = setInterval(tick, 1000); return () => clearInterval(id); }, []);", errors: [{ message: 'This effect starts an interval and clears it on cleanup, which useInterval from \'@koiwu/react-hooklink\' does: Calls a function on an interval.' }] },
    { code: "import { useEffect } from 'react';\nuseEffect(() => { window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);", errors: [{ messageId: 'prefer' }] },
    { code: "import { useState } from 'react';\nconst [theme, setTheme] = useState(() => localStorage.getItem('theme') ?? 'light');", errors: [{ messageId: 'prefer' }] },
    { code: "import React from 'react';\nReact.useEffect(() => { window.localStorage.setItem('theme', theme); }, [theme]);", errors: [{ messageId: 'prefer' }] },
  ],
});

describe('with the specs installed in node_modules', () => {
  const linter = new Linter();
  const config = [
    { files: ['**/*.{ts,tsx}'], languageOptions: { parser: tseslint.parser, parserOptions: { ecmaFeatures: { jsx: true } } } },
    { files: ['**/*.{ts,tsx}'], ...plugin.configs.recommended },
  ];
  const lint = (code, filename) => linter.verify(code, config, filename).map((m) => m.ruleId);

  it('finds web-only exports from the React Native check', () => {
    assert.deepEqual(lint("import { View } from 'react-native';\nimport { useLocalStorage, useDebounce } from '@koiwu/react-hooklink';", 'a.tsx'), ['hooklink/no-web-only-in-native']);
    assert.deepEqual(lint("import { DataTable } from '@koiwu/react-hooklink-ui/table';\nimport '@koiwu/react-hooklink-ui/table.css';", 'Screen.native.tsx'), ['hooklink/no-web-only-in-native']);
    assert.deepEqual(lint("import { useLocalStorage } from '@koiwu/react-hooklink/useLocalStorage';\nimport { useDebounce } from '@koiwu/react-hooklink/useDebounce';", 'Screen.native.tsx'), ['hooklink/no-web-only-in-native']);
  });

  it('knows the real entry points', () => {
    assert.deepEqual(lint("import { useDataView } from '@koiwu/react-hooklink-data/react';", 'a.tsx'), []);
    assert.deepEqual(lint("import { useDataView } from '@koiwu/react-hooklink-data/dist/react.js';", 'a.tsx'), ['hooklink/no-deep-import']);
  });

  it('suggests useInterval from the real core spec', () => {
    assert.deepEqual(lint("import { useEffect } from 'react';\nuseEffect(() => { const id = setInterval(tick, 1000); return () => clearInterval(id); }, []);", 'a.tsx'), ['hooklink/prefer-built-in-hook']);
  });
});
