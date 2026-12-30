import type { Guide } from './guides';

export type Resource = {
  name: string;
  href: string;
  description: string;
  logo?: string;
};

export type PackageListing = {
  label: string;
  name: string;
  resources: Resource[];
};

// Keep links version-free so the directory follows releases on each registry.
function listings(name: string) {
  return {
    npm: { name: 'npm', logo: 'npm.svg', href: 'https://www.npmjs.com/package/' + name,
      description: 'Install the package and review published versions.' },
    yarn: { name: 'Yarn', logo: 'yarn.svg', href: 'https://yarnpkg.com/package/' + name,
      description: 'Get the Yarn command and check dependencies.' },
    hub: { name: 'React Library Hub', logo: 'hub.svg',
      href: 'https://reactlibraryhub.vercel.app/library/' + name.slice(1).replace('/', '~'),
      description: 'See the listing in the React library directory.' },
    npmx: { name: 'npmx', logo: 'npmx.svg', href: 'https://npmx.dev/package/' + name,
      description: 'Browse the source and compare versions.' },
    jsdelivr: { name: 'jsDelivr', logo: 'jsdelivr.svg', href: 'https://www.jsdelivr.com/package/npm/' + name,
      description: 'Copy a CDN link for a specific file or release.' },
    unpkg: { name: 'UNPKG', logo: 'unpkg.svg', href: 'https://app.unpkg.com/' + name,
      description: 'Inspect the files shipped in the latest release.' },
  };
}

const packages = {
  Core: '@koiwu/react-hooklink',
  AI: '@koiwu/react-hooklink-ai',
  Data: '@koiwu/react-hooklink-data',
  UI: '@koiwu/react-hooklink-ui',
  Init: '@koiwu/hooklink-init',
  Check: '@koiwu/hooklink-check',
  ESLint: '@koiwu/eslint-plugin-hooklink',
};

const github = {
  name: 'GitHub', logo: 'github.svg', href: 'https://github.com/wuuster/koiwu',
  description: 'Read the source, report issues or contribute.',
};
const context7 = {
  name: 'Context7', logo: 'context7.svg', href: 'https://context7.com/wuuster/koiwu',
  description: 'Look up Hooklink examples from a coding agent.',
};
const registry = {
  name: 'MCP Registry', logo: 'mcp.svg', href: 'https://registry.modelcontextprotocol.io/?q=io.github.wuuster%2Fhooklink',
  description: 'Find the official record for the Hooklink MCP server.',
};

const core = listings(packages.Core);
const encoded = encodeURIComponent(packages.Core);
export const featured = [core.npm, github, core.yarn, core.hub, context7, registry];

export const ecosystem: Guide = {
  title: 'Ecosystem',
  category: 'Hooklink',
  does: 'React packages, tools and community',
  description: 'Find Hooklink React packages on npm, Yarn and GitHub, connect coding agents through Context7 and the MCP Registry, and check package health and downloads.',
  lead: 'Find a package, connect a coding agent or check how Hooklink is used.',
  blocks: [
    { type: 'h', text: 'Packages and distribution' },
    { type: 'package-directory', packages: Object.entries(packages).map(([label, name]) => ({
      label, name, resources: Object.values(listings(name)),
    })) },
    { type: 'h', text: 'AI and coding agents' },
    { type: 'directory', resources: [
      context7, registry,
      { name: 'Claude Code', logo: 'claudecode.svg', href: github.href + '/tree/master/hooklink-claude-plugin',
        description: 'Install the Hooklink plugin and review skills.' },
      { name: 'Tashan', logo: 'tashan.svg', href: 'https://tashan.sh/capability/pkg-koiwu-react-hooklink-ai',
        description: 'Explore the capabilities of the AI package.' },
      { name: 'findMCP', logo: 'findmcp.svg', href: 'https://findmcp.dev/servers/io-github-wuuster-hooklink',
        description: 'See how to add the server to your MCP client.' },
      { name: 'MCP Central', logo: 'mcpcentral.png', href: 'https://mcpcentral.io/servers/io.github.wuuster/hooklink',
        description: 'Review the server listing and its linked packages.' },
    ] },
    { type: 'h', text: 'Security and quality' },
    { type: 'directory', resources: [
      { name: 'Socket', logo: 'socket.svg', href: 'https://socket.dev/npm/package/' + encoded,
        description: 'Review supply chain signals for Core.' },
      { name: 'Snyk', logo: 'snyk.png', href: 'https://security.snyk.io/package/npm/' + encoded,
        description: 'Check Core versions for known vulnerabilities.' },
      { name: 'npmgraph', logo: 'npmgraph.svg', href: 'https://npmgraph.js.org/?q=' + encoded,
        description: 'Explore the dependency graph for Core.' },
      { name: 'Package Phobia', logo: 'packagephobia.png', href: 'https://packagephobia.com/result?p=' + packages.Core,
        description: 'Compare publish and install sizes across Core releases.' },
    ] },
    { type: 'h', text: 'Downloads and discovery' },
    { type: 'directory', resources: [
      { name: 'npm trends', href: 'https://npmtrends.com/' + packages.Core,
        description: 'Compare Core downloads with other React libraries.' },
      { name: 'npm charts', href: 'https://www.npmcharts.com/compare/' + packages.Core,
        description: 'Chart daily and weekly downloads for Core.' },
      { name: 'npm-stat', href: 'https://npm-stat.com/charts.html?package=' + encoded,
        description: 'View Core downloads over a custom date range.' },
      { name: 'deps.dev', href: 'https://deps.dev/npm/' + encoded,
        description: 'Inspect Core metadata in Open Source Insights.' },
    ] },
    { type: 'h', text: 'Source and community' },
    { type: 'directory', resources: [
      github,
      { name: 'Koiwu Beyan', logo: 'koiwu.svg', href: 'https://koiwu.com/',
        description: 'Meet the maintainer and explore other projects.' },
    ] },
  ],
};
