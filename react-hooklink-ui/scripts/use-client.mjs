// Marks the entry files, and only them, as client code. On a chunk the entries share, the directive does nothing
// for a server but makes Vite warn about it on every build.
import { readFileSync, writeFileSync } from 'node:fs';

for (const entry of ['forms', 'table', 'charts']) {
  const file = new URL(`../dist/${entry}.js`, import.meta.url);
  writeFileSync(file, `"use client";\n${readFileSync(file, 'utf8')}`);
  // one line more at the top, so the source map moves down one line
  const map = new URL(`${file.href}.map`);
  const data = JSON.parse(readFileSync(map, 'utf8'));
  data.mappings = `;${data.mappings}`;
  writeFileSync(map, JSON.stringify(data));
}
