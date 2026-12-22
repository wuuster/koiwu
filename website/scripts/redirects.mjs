// Writes the pages that stay at an old address and send visitors to the same page here. Run after
// `npm run build`, with the old address's path (for example /koiwu/); the result is in dist-redirect/.
import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import site from '../site.json' with { type: 'json' };

const oldPath = (process.argv[2] ?? '/koiwu/').replaceAll('/', '');
const dist = resolve('dist');
const out = resolve('dist-redirect');
rmSync(out, { recursive: true, force: true });

// GitHub Pages cannot send a real redirect, so each page does it: the script keeps ?query and #anchor,
// and the meta refresh covers visitors without scripts. The canonical link tells search engines.
const stub = (to, keepPath = false) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Hooklink has moved</title>
<link rel="canonical" href="${to}">
<script>location.replace(${keepPath
  ? `${JSON.stringify(to)} + location.pathname.replace(/^\\/${oldPath}\\/?/, '') + location.search + location.hash`
  : `${JSON.stringify(to)} + location.search + location.hash`})</script>
<meta http-equiv="refresh" content="0; url=${to}">
</head>
<body><p>Hooklink has moved to <a href="${to}">${to}</a>.</p></body>
</html>
`;

let pages = 0;
for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const from = join(entry.parentPath, entry.name);
  const path = relative(dist, from);
  const to = join(out, path);
  const isPage = entry.name === 'index.html';
  // Text files (Markdown and llms) cannot redirect, so they are copied; search verification must stay.
  if (!isPage && !/\.(md|txt)$/.test(entry.name) && !/^google\w+\.html$/.test(entry.name)) continue;
  if (entry.name === 'robots.txt') continue;
  mkdirSync(dirname(to), { recursive: true });
  if (isPage) {
    const folder = dirname(path) === '.' ? '' : dirname(path) + '/';
    writeFileSync(to, stub(site.url + folder));
    pages++;
  } else copyFileSync(from, to);
}
writeFileSync(join(out, '404.html'), stub(site.url, true));
writeFileSync(join(out, '.nojekyll'), '');
console.log(`Wrote ${pages} redirect pages to dist-redirect/.`);
