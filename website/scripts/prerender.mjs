// Turns the built app into one HTML file per page, with its own title, description and content,
// plus the sitemap and robots.txt. Run by `npm run build`, after the client and server builds.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dist = 'dist';
const { render, routes, site, markdownFor, version, updatedOn, packageOf } = await import(pathToFileURL(path.resolve('dist-server/entry-server.js')).href);
const template = fs.readFileSync(`${dist}/index.html`, 'utf8');

for (const marker of ['<!--seo-->', '<div id="root"></div>', '<title>']) {
  if (!template.includes(marker)) throw new Error(`dist/index.html lacks ${marker}`);
}

// Include the README for the exact version used by this build alongside older archives.
fs.mkdirSync(`${dist}/versions`, { recursive: true });
fs.copyFileSync('../react-hooklink/README.md', `${dist}/versions/${version}.md`);

const problems = [];
// Template presentation belongs in the shared styles. Demo internals are deliberately excluded.
for (const name of ['ReferencePage', 'HookPage', 'ComponentPage', 'GuidePage', 'DemoToolbar', 'Card', 'showcase/Lab']) {
  const source = fs.readFileSync('src/' + name + '.tsx', 'utf8');
  if (/\bstyle\s*=\s*\{/.test(source)) problems.push(name + ': use shared template styles');
  if (name !== 'DemoToolbar' && /className="(?:toolbar|lab-head)"/.test(source)) problems.push(name + ': reuse DemoToolbar');
}
const released = JSON.parse(fs.readFileSync('released.json', 'utf8'));
const pkg = (dir) => released[dir];
const index = [`# Hooklink ${version} (core ${version}, UI ${pkg('react-hooklink-ui')}, data ${pkg('react-hooklink-data')}, AI ${pkg('react-hooklink-ai')})`, '', '> React and TypeScript hooks, forms, charts, data tools and AI pieces.', '', 'Import only what you use. Hooklink is ES modules and only its CSS files are side effects, so bundlers drop the rest. Most hooks are under 1 KB gzipped; the largest, useForm, is about 6 KB.', '', '## When to use Hooklink', '',
  'Use it in a React 18 or 19 app when a job below comes up, instead of writing it by hand:', '',
  '- State, timers, storage, browser values and accessibility behaviour: `@koiwu/react-hooklink`, one hook per job, no dependencies.',
  '- Forms held by a small typed engine (`useForm`), with accessible fields, charts and a data table: core, plus `@koiwu/react-hooklink-ui`.',
  '- CSV or JSON files opened, summed and charted in the browser with exact decimals: `@koiwu/react-hooklink-data`.',
  '- Streamed chat, tool approvals and answers about data from a model you call: `@koiwu/react-hooklink-ai`.', '',
  'Use something else when the app has to run in React Native (most UI is web only), when you need a form library with a large ecosystem of adapters (React Hook Form), when you want full control of table markup (TanStack Table), or when the data belongs on a server or database.', '',
  '## Documentation', ''];
const chapters = [];
const perPackage = { core: [], ui: [], data: [], ai: [] };
const ai = [];
const seen = { title: new Map(), description: new Map() };

for (const route of routes) {
  const { title, description, head, body } = render(route);
  const where = route || 'home';
  if (route !== '404') {
    const fileName = (route || 'index') + '.md';
    const chapter = markdownFor(route);
    const layouts = [...body.matchAll(/data-template="([^"]+)"/g)];
    const layout = layouts[0]?.[1];
    if (layouts.length !== 1 || !(route ? ['reference', 'overview', 'guide'] : ['home']).includes(layout)) {
      problems.push(where + ': expected one approved page template');
    }
    if (layout === 'reference') {
      const order = ['demo', 'guidance', 'api'];
      const targets = [...body.matchAll(/href="#(demo|guidance|api)"/g)].map(m => m[1]);
      if (targets.join() !== order.join() || !body.includes('class="pager"')) problems.push(where + ': reference navigation');
      let previous = -1;
      for (const id of order) {
        const marker = 'id="' + id + '"';
        const at = body.indexOf(marker);
        if (at <= previous || at !== body.lastIndexOf(marker)) problems.push(where + ': missing, repeated or misplaced ' + id);
        previous = at;
      }
      // A signature or a table of props has to follow the heading.
      if (!/^## API\n+(?:`{3}ts\n\S|\| Name)/m.test(chapter) || /id="api"[^]*?<pre[^>]*><code><\/code>/.test(body)) problems.push(where + ': empty API section');
      if (!chapter.includes('## When to use it')) problems.push(where + ': missing Markdown guidance');
    }
    for (const nav of body.matchAll(/<nav [^>]*aria-label="On this page"[^>]*>(.*?)<\/nav>/gs)) {
      for (const link of nav[1].matchAll(/href="#([^"]+)"/g)) {
        if (!body.includes('id="' + link[1] + '"')) problems.push(where + ': missing section ' + link[1]);
      }
    }
    fs.writeFileSync(path.join(dist, fileName), chapter);
    chapters.push(chapter);
    perPackage[packageOf(route)]?.push(chapter);
    (packageOf(route) === 'ai' ? ai : index).push('- [' + chapter.split('\n')[0].slice(2) + '](' + site + fileName + '): ' + description);
  }

  const html = template
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${title}</title>`)
    .replace('<!--seo-->', () => head)
    .replace('<div id="root"></div>', () => `<div id="root">${body}</div>`);

  // The checks a search engine would make, so a bad page fails the build instead of the ranking.
  if (body.includes('<!--$!-->')) problems.push(where + ': incomplete server-rendered demo boundary');
  const h1s = html.match(/<h1[\s>]/g)?.length ?? 0;
  if (h1s !== 1) problems.push(`${where}: ${h1s} <h1> elements, expected 1`);
  if (route !== '404') {
    if (!html.includes(`<link data-hooklink-meta rel="canonical" href="${site}${route ? route + '/' : ''}">`)) problems.push(`${where}: canonical link missing or wrong`);
    if (title.length >= 60) problems.push(`${where}: title is ${title.length} characters, not under 60`);
    if (description.length < 120 || description.length > 160) problems.push(`${where}: description is ${description.length} characters, outside 120-160`);
    for (const [kind, value] of [['title', title], ['description', description]]) {
      if (seen[kind].has(value)) problems.push(`${where}: same ${kind} as ${seen[kind].get(value)}`);
      seen[kind].set(value, where);
    }
  }
  const schemas = Array.from(head.matchAll(/<script [^>]*type="application\/ld\+json">(.+?)<\/script>/g), m => JSON.parse(m[1]));
  if (route === '404') {
    if (schemas.length || head.includes('rel="canonical"') || !head.includes('content="noindex')) problems.push('404: invalid indexing tags');
  } else if (route) {
    const article = schemas.find(x => x['@type'] === 'TechArticle');
    const crumbs = schemas.find(x => x['@type'] === 'BreadcrumbList');
    if (article?.url !== site + route + '/' || crumbs?.itemListElement.at(-1)?.item !== article.url) problems.push(where + ': invalid structured data');
  }
  if (!html.includes('og:image')) problems.push(`${where}: no share image`);
  // The developer's email address is added in the browser, so it must not be in any page.
  if (/@gmail\.com|koiwu\.beyan/i.test(html)) problems.push(`${where}: contains the developer's email address`);

  const file = route === '404' ? `${dist}/404.html` : route ? `${dist}/${route}/index.html` : `${dist}/index.html`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
}

if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}

for (const [name, pages] of Object.entries(perPackage)) {
  fs.writeFileSync(path.join(dist, `llms-${name}.txt`), pages.join('\n'));
}
index.push('', '## MCP server', '',
  'Gives a coding agent these docs as tools.', '',
  `- [MCP server](${site}mcp-server/): run it locally; it reads the versions you installed.`,
  `- [Hosted MCP server](${site}hosted-mcp/): the released docs, nothing to install.`, '',
  '    claude mcp add hooklink -- npx -p @koiwu/react-hooklink-ai hooklink-mcp',
  '    claude mcp add --transport http hooklink https://hooklink.org/mcp');
index.push('', '## AI', '', ...ai, '', '## Full text', '', ...['core', 'ui', 'data', 'ai'].map((name) => `- [${name} package](${site}llms-${name}.txt)`), `- [everything](${site}llms-full.txt)`);
fs.writeFileSync(path.join(dist, 'llms.txt'), index.join('\n') + '\n');
fs.writeFileSync(path.join(dist, 'llms-full.txt'), chapters.join('\n'));
const urls = routes.filter((route) => route !== '404').map((route) => ({ url: `${site}${route ? route + '/' : ''}`, date: updatedOn(route) }));
fs.writeFileSync(
  `${dist}/sitemap.xml`,
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(({ url, date }) => `  <url><loc>${url}</loc>${date ? `<lastmod>${date}</lastmod>` : ''}</url>`)
    .join('\n')}\n</urlset>\n`,
);
// A preview build (VITE_PREVIEW) is closed to crawlers; the published site is open.
const preview = Boolean(process.env.VITE_PREVIEW);
fs.writeFileSync(`${dist}/robots.txt`, preview ? 'User-agent: *\nDisallow: /\n' : `User-agent: *\nAllow: /\n\nSitemap: ${site}sitemap.xml\n`);

console.log(`Drew ${routes.length} pages, a sitemap of ${urls.length} addresses and robots.txt.`);
