// Used only when the site is built: draws a page to HTML so it can be read without running any script.
import { renderToString } from 'react-dom/server';
import { App } from './App';
import { samples } from './samples';
import { samples as labSamples } from './showcase/samples';
import { names } from './catalog';
import { componentDocs, componentNames, isComponentName, packageOfEntry } from './components';
import { guideNames } from './guides';
import { aiGuideNames } from './aiGuides';
import { escapeHtml, headTags, metaFor, SITE_URL, type Route } from './seo';

/** Every page of the site, the home page first and the page for wrong addresses last. */
export const routes: Route[] = ['', ...guideNames, ...componentNames, ...names, '404'];
export const site = SITE_URL;

export function render(route: Route) {
  const { title, description } = metaFor(route);
  return {
    title: escapeHtml(title),
    description,
    head: headTags(route),
    body: renderToString(<App route={route} />),
  };
}

// A missing example otherwise passes type checking and fails only after clicking Code.
for (const name of names) {
  if (!samples[name]?.trim()) throw new Error(`Missing hook example for ${name}`);
}
for (const name of componentNames) {
  if (!labSamples['c-' + name]?.trim()) throw new Error(`Missing component example for ${name}`);
}
export { markdownFor } from './markdown';
export { version } from './library';
export { updatedOn } from './updated';

/** The words for each page's share picture. */
export const cards = () => routes.filter((route) => route && route !== '404').map((route) => ({
  route,
  heading: metaFor(route).title.split(' | ')[0]!,
  line: metaFor(route).description,
}));

/** Which package a page belongs to, for the per-package llms files. */
export function packageOf(route: Route): 'core' | 'ui' | 'data' | 'ai' | '' {
  if ((aiGuideNames as string[]).includes(route)) return 'ai';
  if (isComponentName(route)) return packageOfEntry(componentDocs[route].entry);
  if (route === 'data-engine' || route === 'open-large-csv') return 'data';
  if (['components', 'data-table', 'charts', 'dashboard'].includes(route)) return 'ui';
  return route ? 'core' : '';
}
