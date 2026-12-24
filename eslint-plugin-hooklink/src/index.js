// ESLint rules for the Hooklink packages. The first rules match trap ids in the packages' docs/spec.json; the
// others read the installed specs (platforms, client, entries, replaces, deprecated).
import decimalWithoutScale from './rules/decimal-without-scale.js';
import inspectorInProduction from './rules/inspector-in-production.js';
import missingStylesheet from './rules/missing-stylesheet.js';
import nativeNeedsChanges from './rules/native-needs-changes.js';
import noBrowserOnlyInSsr from './rules/no-browser-only-in-ssr.js';
import noDeepImport from './rules/no-deep-import.js';
import noDeprecated from './rules/no-deprecated.js';
import noWebOnlyInNative from './rules/no-web-only-in-native.js';
import preferBuiltInHook from './rules/prefer-built-in-hook.js';
import preferUseDebounce from './rules/prefer-use-debounce.js';
import stateSwitchOptions from './rules/state-switch-options.js';
import streamLiveRegion from './rules/stream-live-region.js';
import sumAsNumber from './rules/sum-as-number.js';

const rules = {
  'decimal-without-scale': decimalWithoutScale,
  'inspector-in-production': inspectorInProduction,
  'missing-stylesheet': missingStylesheet,
  'native-needs-changes': nativeNeedsChanges,
  'no-browser-only-in-ssr': noBrowserOnlyInSsr,
  'no-deep-import': noDeepImport,
  'no-deprecated': noDeprecated,
  'no-web-only-in-native': noWebOnlyInNative,
  'prefer-built-in-hook': preferBuiltInHook,
  'prefer-use-debounce': preferUseDebounce,
  'state-switch-options': stateSwitchOptions,
  'stream-live-region': streamLiveRegion,
  'sum-as-number': sumAsNumber,
};

const plugin = {
  meta: { name: '@koiwu/eslint-plugin-hooklink', version: '0.1.0' },
  rules,
  configs: {},
};

// Errors for what gives wrong numbers or crashes; warnings for the rest, which still show in the editor and in an
// agent's lint output without blocking a first build.
plugin.configs.recommended = {
  name: 'hooklink/recommended',
  plugins: { hooklink: plugin },
  rules: {
    'hooklink/decimal-without-scale': 'error',
    'hooklink/sum-as-number': 'error',
    'hooklink/no-browser-only-in-ssr': 'error',
    'hooklink/no-web-only-in-native': 'error',
    'hooklink/state-switch-options': 'error',
    'hooklink/inspector-in-production': 'warn',
    'hooklink/no-deep-import': 'warn',
    'hooklink/missing-stylesheet': 'warn',
    'hooklink/native-needs-changes': 'warn',
    'hooklink/prefer-use-debounce': 'warn',
    'hooklink/prefer-built-in-hook': 'warn',
    'hooklink/no-deprecated': 'warn',
    'hooklink/stream-live-region': 'warn',
  },
};

// Every rule an error, for a team that wants CI to enforce all of them.
plugin.configs.strict = {
  name: 'hooklink/strict',
  plugins: { hooklink: plugin },
  rules: Object.fromEntries(Object.keys(plugin.configs.recommended.rules).map((rule) => [rule, 'error'])),
};

export default plugin;
