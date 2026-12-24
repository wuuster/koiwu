// Keep labels, install commands and exported projects aligned with this build.
import core from '../../node_modules/@koiwu/react-hooklink/package.json?raw';
import ui from '../../node_modules/@koiwu/react-hooklink-ui/package.json?raw';
import data from '../../node_modules/@koiwu/react-hooklink-data/package.json?raw';
import ai from '../../node_modules/@koiwu/react-hooklink-ai/package.json?raw';

export const packageVersions = {
  core: (JSON.parse(core) as { version: string }).version,
  ui: (JSON.parse(ui) as { version: string }).version,
  data: (JSON.parse(data) as { version: string }).version,
  ai: (JSON.parse(ai) as { version: string }).version,
};
export const version = packageVersions.core;
export const releaseLine = version.split('.').slice(0, 2).join('.');
