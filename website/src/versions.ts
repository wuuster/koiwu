// The versions on npm, which the site describes. The packages in this repository can be ahead of them.
// Keep labels, install commands and exported projects to these, and change released.json after a release.
import released from '../released.json';

export const packageVersions = {
  core: released['react-hooklink'],
  ui: released['react-hooklink-ui'],
  data: released['react-hooklink-data'],
  ai: released['react-hooklink-ai'],
};
/** The project tools, which are packages of their own. */
export const toolVersions = {
  init: released['hooklink-init'],
  check: released['hooklink-check'],
  eslint: released['eslint-plugin-hooklink'],
};
export const version = packageVersions.core;
export const releaseLine = version.split('.').slice(0, 2).join('.');
