import { releases } from './changelog';
import sizes from '../.generated/sizes.json';
import total from '../.generated/size.json';
import aiSizes from '../.generated/ai-sizes.json';
import { isHookName, names } from './catalog';
import { componentDocs, componentNames, componentImport, isComponentName, type ComponentDoc } from './components';
import { compatibility, mistakes } from './facts';
import { guides, guideNames, isGuideName } from './guides';
import type { Resource } from './ecosystem';
import { notes } from './hookNotes';
import { descriptionOf, signatureOf, typesFor, version } from './library';
import { samples } from './samples';
import { samples as labs } from './showcase/samples';
import { SITE_URL, type Route } from './seo';

const quote = String.fromCharCode(96).repeat(3);
const code = (s:string, lang='tsx') => s.trim() ? [quote+lang,s.trim(),quote].join('\n') : '';
const bullets = (a:string[]) => a.map(s=>'- '+s).join('\n');
const directory = (items: Resource[], label?: string) => bullets(items.map(({ name, href, description }) => {
  const title = label ? `View ${label} on ${name}` : name;
  return `[${title}](${href}) — ${description}`;
}));
const table = (head:string[], rows:string[][]) => [head, head.map(()=> '---'), ...rows]
  .map(row=>'| '+row.map(cell=>cell.replaceAll('|','\\|').replaceAll('\n',' ')).join(' | ')+' |').join('\n');
const links = (a:string[]) => bullets(a.map(s=>'['+(isGuideName(s)?guides[s].title:s)+']('+SITE_URL+s+'/)'));
const sizeTable = (rows:[string, number][]) => table(['Export','Gzipped (bytes)'], rows.map(([name, bytes]) => [name, bytes.toLocaleString('en-US')]));

/** What the package's spec says about an export: the mistakes it invites and where it works. */
function factsOf(name: string) {
  const traps = mistakes(name);
  return [...(traps.length ? ['## Common mistakes', bullets(traps)] : []), '## Compatibility', table(['Where', 'What to know'], compatibility(name))];
}

export function markdownFor(route: Route) {
  const title = isGuideName(route) ? guides[route].title : route || 'Hooklink';
  const out = ['# '+title,'[Hooklink '+version+']('+SITE_URL+(route ? route+'/' : '')+')'];
  if (isHookName(route)) {
    const n = notes[route];
    out.push(...descriptionOf(route), '## When to use it', n.when, 'Since '+n.since, '## API',code(signatureOf(route),'ts'),
      code(typesFor(route),'ts'), '## Example', code(samples[route]!),bullets(n.notes),...factsOf(route),links(n.related));
  } else if (isComponentName(route)) {
    const d: ComponentDoc = componentDocs[route];
    out.push(d.lead,'## Imports',code(componentImport(route)),'## Example',code(labs['c-'+route]!), '## When to use it', d.when,
      '## API', table(['Name','Type','Description'],d.props), ...(d.example ? ['## In your app', d.example.intro, code(d.example.code)] : []),bullets(d.notes),...factsOf(route),links(d.related));
  } else if (isGuideName(route)) {
    const guide = guides[route];
    out.push(guide.lead);
    if (route==='agent-evals') out.push('One Hooklink 1.7 app · 137.6 kB gzipped · 891 nonblank lines · $1.16 · 7m 05s · 45/45 checks passed', '[18 exercises (ZIP)]('+SITE_URL+'downloads/hooklink-17-exercises.zip) · [Results (ZIP)]('+SITE_URL+'downloads/hooklink-17-results.zip) · [Comparison report]('+SITE_URL+'downloads/hooklink-against-ordinary-libraries.md)');
    if (guide.package) {
      const packages = guide.package === 'data' ? ['data'] : ['ui', 'core', ...(route === 'components' ? [] : ['data'])];
      out.push(code('npm install '+packages.map(pkg => '@koiwu/react-hooklink'+(pkg === 'core' ? '' : '-'+pkg)).join(' '), 'sh'));
    }
    if (route === 'changelog') for (const release of releases) {
      out.push('## ' + release.version + (release.date ? ' — ' + release.date : ''), release.headline, release.summary);
      for (const section of release.sections) out.push('### ' + section.heading, bullets(section.items));
    }
    if (route==='versions') out.push(bullets(releases.filter(r => r.version.startsWith('1.')).map(r => r.version).map(v=>'['+v+']('+SITE_URL+'versions/'+v+'.md)')));
    for (const b of guides[route].blocks) {
      switch (b.type) {
        case 'p': out.push(b.text); break;
        case 'h': out.push('## '+b.text); break;
        case 'client-setup':
          out.push('If you already have mcpServers, merge the hooklink entry and keep your other servers.');
          for (const client of b.clients) {
            out.push('### ' + client.name);
            for (const mode of ['Local', 'Hosted'] as const) {
              const setup = client[mode];
              out.push('#### ' + mode, setup.instruction, code(setup.value, setup.format));
            }
          }
          break;
        case 'directory': out.push(directory(b.resources)); break;
        case 'package-directory':
          for (const pkg of b.packages) out.push('### ' + pkg.label + ' · ' + pkg.name, directory(pkg.resources, pkg.label));
          break;
        case 'example': out.push('### '+b.name,code(b.code)); break;
        case 'command': out.push(code(b.code,'sh')); break;
        case 'code': out.push(code(b.code, /^(?:# |npm |npx |claude )/.test(b.code) ? 'sh' : 'tsx')); break;
        case 'copy': out.push('### '+b.title, code(b.value, 'text')); break;
        case 'links': out.push(links(b.pages)); break;
        case 'list': out.push(bullets(b.items)); break;
        case 'table': out.push(table(b.head,b.rows)); break;
      }
    }
    // The page draws these itself, so they are not among the guide's blocks.
    if (route==='benchmarks') out.push('## Size of each import',
      'Each row is a production build of that export alone, with React left out, minified with esbuild and gzipped, the same way CI checks the budgets. Shared helpers make the numbers non-additive.',
      '### Core', 'All of them together come to '+total.all.toLocaleString('en-US')+' bytes.', sizeTable(sizes as [string, number][]),
      '### AI package', 'With React and the other Hooklink packages left out.', sizeTable(aiSizes as [string, number][]));
  } else {
    out.push('Typed React hooks, form controls, charts and browser data tools.',code('npm install @koiwu/react-hooklink','sh'),
      '## Guides',links(guideNames),'## Core',links(names),'## UI and data',links(componentNames));
  }
  return out.filter(Boolean).join('\n\n')+'\n';
}
