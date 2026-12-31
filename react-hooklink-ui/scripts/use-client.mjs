// Marks the entry files, and only them, as client code. On a chunk the entries share, the directive does nothing
// for a server but makes Vite warn about it on every build.
import { readFileSync, writeFileSync } from 'node:fs';

for (const entry of ['forms', 'table', 'charts']) {
  const file = new URL(`../dist/${entry}.js`, import.meta.url);
  writeFileSync(file, `"use client";\n${readFileSync(file, 'utf8')}`);
}
