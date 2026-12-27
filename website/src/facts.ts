import aiSizes from '../.generated/ai-sizes.json';
import budgets from '../.generated/budgets.json';
import raw from '../.generated/facts.json';
import sizes from '../.generated/sizes.json';
import site from '../site.json';
import { packageVersions } from './versions';

const SITE_URL = site.url;

interface Fact {
  package: string;
  status: string;
  client: boolean;
  server: string;
  native: string;
  nativeNote?: string;
  role?: string;
  keyboard?: string;
  sensitive?: string[];
  /** The mistake, and the lint rule that catches it when there is one. */
  traps?: string[][];
}
const facts = raw as unknown as Record<string, Fact | undefined>;
const bytes = new Map([...sizes, ...aiSizes] as Array<[string, number]>);
const versions: Record<string, string> = {
  'react-hooklink': packageVersions.core, 'react-hooklink-ui': packageVersions.ui, 'react-hooklink-data': packageVersions.data, 'react-hooklink-ai': packageVersions.ai,
};
const count = (n: number) => n.toLocaleString('en-US');

function factFor(name: string): Fact {
  const fact = facts[name];
  if (!fact) throw new Error(`No package spec has an entry for ${name}.`);
  return fact;
}

function stability({ status, package: dir }: Fact) {
  if (status === 'experimental') return 'Experimental. It can change in any release.';
  if (status !== 'stable') return 'Deprecated. It will be removed in a later major version.';
  const [major, minor] = versions[dir]!.split('.');
  return major === '0' ? `Stable in ${major}.${minor}. The package is still before 1.0.` : `Stable for all of ${major}.x.`;
}

/** The rows of a reference page's Compatibility table, from the spec inside the package. */
export function compatibility(name: string): Array<[string, string]> {
  const fact = factFor(name);
  const native = { works: 'Works.', 'needs-changes': 'Needs changes.', 'web-only': 'Web only.' }[fact.native] ?? fact.native;
  const size = bytes.get(name);
  const budget = (budgets.budgets as Record<string, number>)[name];
  return [
    ['Stability', stability(fact)],
    ['On a server', fact.server],
    ...(fact.client ? [['Next.js', 'Use it in a client component: add `\'use client\'` to the file.'] as [string, string]] : []),
    ['React Native', native + (fact.nativeNote ? ' ' + fact.nativeNote : '')],
    ...(fact.role ? [['Screen readers', fact.role] as [string, string]] : []),
    ...(fact.keyboard ? [['Keyboard', fact.keyboard] as [string, string]] : []),
    ...(size ? [['Size', `${count(size)} bytes gzipped${budget && fact.package === 'react-hooklink' ? `. CI allows up to ${count(budget)}` : ''}.`] as [string, string]] : []),
    ...(fact.sensitive ? [['Private data', fact.sensitive.join(' ')] as [string, string]] : []),
  ];
}

/** Mistakes that compile and look right, as sentences. */
export const mistakes = (name: string): string[] =>
  (factFor(name).traps ?? []).map(([text, rule]) => (rule ? `${text} The [${rule}](${SITE_URL}lint-rules/) lint rule catches this.` : text!));
