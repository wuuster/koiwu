import data from '../.generated/updated.json';
import { componentDocs, isComponentName, packageOfEntry } from './components';
import type { Route } from './seo';

/** The day a page's sources last changed, as YYYY-MM-DD, or '' when the build had no git history. */
export function updatedOn(route: Route): string {
  const hook = (data.hooks as Record<string, string>)[route];
  const from = isComponentName(route) ? data[packageOfEntry(componentDocs[route].entry)] : hook;
  // A page changes when its library source or the site's own text does, whichever is later.
  return [from ?? '', data.site].sort().at(-1) ?? '';
}
