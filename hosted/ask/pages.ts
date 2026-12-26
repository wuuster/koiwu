// The website's own pages, as the Markdown its build writes beside each one. The bot answers from these.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '../../react-hooklink-ai/src/mcp/docs';
import site from '../../website/site.json';

export interface SitePage extends Page {
  /** The page's address, which is also its `path`, so the docs tools name it in what they return. */
  url: string;
  /** What the page is for, in a sentence. */
  about: string;
}

/** The front page lists the others, and the changelog and 404 page would only crowd out better answers. */
const LEFT_OUT = new Set(['index', '404']);

/** Reads every `<route>.md` in `dir`. The archived READMEs are in a folder below it, so they are not read. */
export function loadSitePages(dir: string): SitePage[] {
  const pages = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md') && !LEFT_OUT.has(entry.name.slice(0, -3)))
    .map((entry) => readPage(readFileSync(join(dir, entry.name), 'utf8'), entry.name.slice(0, -3)));
  if (!pages.length) throw new Error(`There are no pages in ${dir}. Build the website first.`);
  return pages.sort((a, b) => a.name.localeCompare(b.name));
}

/** The second line of each page is `[Hooklink 1.6.0](https://hooklink.github.io/useDebounce/)`. */
function readPage(text: string, name: string): SitePage {
  const [, version, url] = /^\[Hooklink ([\d.]+)\]\(([^)\s]+)\)$/m.exec(text) ?? [];
  if (!version || !url) throw new Error(`${name}.md doesn't start with its version and address.`);
  // The bot links to this address, so it has to be this page's own, on this site.
  if (!/^[A-Za-z0-9][\w-]*$/.test(name) || url !== new URL(`${name}/`, site.url).href) throw new Error(`${name}.md gives its address as ${url}, which isn't its own.`);
  const title = /^# (.+)$/m.exec(text)?.[1] ?? name;
  // The address is in `path`. Left in the text, that line would stand where find_hook looks for what a page is about.
  const body = text.replace(/^\[Hooklink [^\n]*\n+/m, '');
  const about = body.split('\n\n').slice(1).find((part) => /^[A-Z`*0-9]/.test(part)) ?? '';
  return { package: 'Hooklink docs', version, path: url, url, name, title, text: body, about: firstSentence(about) };
}

const firstSentence = (text: string) => {
  const sentence = text.replace(/\s+/g, ' ').split(/(?<=[.!?]) /)[0]!;
  return sentence.length > 110 ? sentence.slice(0, 107).replace(/\s+\S*$/, '') + '…' : sentence;
};
