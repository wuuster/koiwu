import { releases } from './changelog';
import sizes from '../.generated/sizes.json';
import total from '../.generated/size.json';
import aiSizes from '../.generated/ai-sizes.json';
import { isHookName, names } from './catalog';
import { componentDocs, componentNames, importPaths, stylesFor, isComponentName, type ComponentDoc } from './components';
import { guides, guideNames, isGuideName } from './guides';
import { notes } from './hookNotes';
import { descriptionOf, signatureOf, typesFor, version } from './library';
import { samples } from './samples';
import { samples as labs } from './showcase/samples';
import { SITE_URL, type Route } from './seo';

const quote = String.fromCharCode(96).repeat(3);
const code = (s:string, lang='tsx') => s.trim() ? [quote+lang,s.trim(),quote].join('\n') : '';
const bullets = (a:string[]) => a.map(s=>'- '+s).join('\n');
const table = (head:string[], rows:string[][]) => [head, head.map(()=> '---'), ...rows]
  .map(row=>'| '+row.map(cell=>cell.replaceAll('|','\\|').replaceAll('\n',' ')).join(' | ')+' |').join('\n');
const links = (a:string[]) => bullets(a.map(s=>'['+(isGuideName(s)?guides[s].title:s)+']('+SITE_URL+s+'/)'));
const sizeTable = (rows:[string, number][]) => table(['Export','Gzipped (bytes)'], rows.map(([name, bytes]) => [name, bytes.toLocaleString('en-US')]));

export function markdownFor(route: Route) {
  const title = isGuideName(route) ? guides[route].title : route || 'Hooklink';
  const out = ['# '+title,'[Hooklink '+version+']('+SITE_URL+(route ? route+'/' : '')+')'];
  if (isHookName(route)) {
    const n = notes[route];
    out.push(n.when, 'Since '+n.since, ...descriptionOf(route), '## API',code(signatureOf(route),'ts'),
      code(typesFor(route),'ts'), '## Example', code(samples[route]!),bullets(n.notes),links(n.related));
  } else if (isComponentName(route)) {
    const d: ComponentDoc = componentDocs[route], path = importPaths[d.entry];
    out.push(d.lead,code([`import { ${route} } from '${path.from}';`, ...stylesFor(d.entry).map(css => `import '${css}';`)].join('\n')),code(labs['c-'+route]!),
      table(['Name','Type','Description'],d.props), ...(d.example ? ['## In your app', d.example.intro, code(d.example.code)] : []),bullets(d.notes),links(d.related));
  } else if (isGuideName(route)) {
    out.push(guides[route].lead);
    if (route === 'changelog') for (const release of releases) {
      out.push('## ' + release.version + (release.date ? ' — ' + release.date : ''), release.headline, release.summary);
      for (const section of release.sections) out.push('### ' + section.heading, bullets(section.items));
    }
    if (route==='versions') out.push(bullets(releases.filter(r => r.version.startsWith('1.')).map(r => r.version).map(v=>'['+v+']('+SITE_URL+'versions/'+v+'.md)')));
    for (const b of guides[route].blocks) {
      switch (b.type) {
        case 'p': out.push(b.text); break;
        case 'h': out.push('## '+b.text); break;
        case 'example': out.push('### '+b.name,code(b.code)); break;
        case 'command': out.push(code(b.code,'sh')); break;
        case 'code': out.push(code(b.code)); break;
        case 'copy': break;
        case 'links': out.push(links(b.pages)); break;
        case 'list': out.push(bullets(b.items)); break;
        case 'table': out.push(table(b.head,b.rows)); break;
      }
    }
    // The page draws these itself, so they are not among the guide's blocks.
    if (route==='benchmarks') out.push('## Size of each import',
      'Each row is a production build of that export alone, with React left out, minified and gzipped at level 9. Shared helpers make the numbers non-additive.',
      '### Core', 'All of them together come to '+total.all.toLocaleString('en-US')+' bytes.', sizeTable(sizes as [string, number][]),
      '### AI package', 'With React and the other Hooklink packages left out.', sizeTable(aiSizes as [string, number][]));
  } else {
    out.push('Typed React hooks, form controls, charts and browser data tools.',code('npm install @koiwu/react-hooklink','sh'),
      '## Guides',links(guideNames),'## Core',links(names),'## UI and data',links(componentNames));
  }
  return out.filter(Boolean).join('\n\n')+'\n';
}
