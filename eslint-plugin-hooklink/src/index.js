// ESLint rules for the Hooklink packages. The first rules match trap ids in the packages' docs/spec.json; the
// others read the installed specs (platforms, client, entries, replaces, deprecated).
import decimalWithoutScale from './rules/decimal-without-scale.js';
import inspectorInProduction from './rules/inspector-in-production.js';
import missingStylesheet from './rules/missing-stylesheet.js';
import noBrowserOnlyInSsr from './rules/no-browser-only-in-ssr.js';
import noDeepImport from './rules/no-deep-import.js';
import noDeprecated from './rules/no-deprecated.js';
import noWebOnlyInNative from './rules/no-web-only-in-native.js';
import preferBuiltInHook from './rules/prefer-built-in-hook.js';
import preferUseDebounce from './rules/prefer-use-debounce.js';
import sumAsNumber from './rules/sum-as-number.js';

const rules = {
  'decimal-without-scale': decimalWithoutScale,
  'inspector-in-production': inspectorInProduction,
  'missing-stylesheet': missingStylesheet,
  'no-browser-only-in-ssr': noBrowserOnlyInSsr,
  'no-deep-import': noDeepImport,
  'no-deprecated': noDeprecated,
  'no-web-only-in-native': noWebOnlyInNative,
  'prefer-built-in-hook': preferBuiltInHook,
  'prefer-use-debounce': preferUseDebounce,
  'sum-as-number': sumAsNumber,
};

const plugin = {
  meta: { name: '@koiwu/eslint-plugin-hooklink', version: '0.1.0' },
  rules,
  configs: {},
};

plugin.configs.recommended = {
  name: 'hooklink/recommended',
  plugins: { hooklink: plugin },
  rules: {
    'hooklink/decimal-without-scale': 'error',
    'hooklink/inspector-in-production': 'error',
    'hooklink/missing-stylesheet': 'warn',
    'hooklink/no-browser-only-in-ssr': 'error',
    'hooklink/no-deep-import': 'error',
    'hooklink/no-deprecated': 'warn',
    'hooklink/no-web-only-in-native': 'error',
    'hooklink/prefer-built-in-hook': 'warn',
    'hooklink/prefer-use-debounce': 'warn',
    'hooklink/sum-as-number': 'error',
  },
};

export default plugin;
