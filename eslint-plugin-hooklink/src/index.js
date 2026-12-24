// ESLint rules for the Hooklink packages. Each rule matches a trap id in the packages' docs/spec.json.
import decimalWithoutScale from './rules/decimal-without-scale.js';
import inspectorInProduction from './rules/inspector-in-production.js';
import missingStylesheet from './rules/missing-stylesheet.js';
import preferUseDebounce from './rules/prefer-use-debounce.js';
import sumAsNumber from './rules/sum-as-number.js';

const rules = {
  'decimal-without-scale': decimalWithoutScale,
  'inspector-in-production': inspectorInProduction,
  'missing-stylesheet': missingStylesheet,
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
    'hooklink/prefer-use-debounce': 'warn',
    'hooklink/sum-as-number': 'error',
  },
};

export default plugin;
