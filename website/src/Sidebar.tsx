import { useEffect, useRef, useState } from 'react';
import { catalog, groups, names, isHookName } from './catalog';
import { aiGroups, componentDocs, componentGroups, componentNames, isComponentName, packageOfEntry } from './components';
import { Icon } from './Controls';
import { agentDocNames, aiGuideNames } from './aiGuides';
import { projectToolNames } from './toolGuides';
import { guides, isGuideName, type GuideName } from './guides';
import { Link } from './router';
import { NPM_URL, REPOSITORY, type Route } from './seo';

const sections = ['Core', 'AI', 'Data', 'UI'] as const;
type Section = typeof sections[number];
const topics: Record<Section, GuideName[]> = {
  Core: ['getting-started', 'recipes', 'debounce-search-input', 'validate-form-zod', 'compare', 'vs-react-hook-form', 'nextjs', 'react-native', 'benchmarks', 'agent-evals', 'inspector', 'ecosystem', 'contribute'],
  UI: ['components', 'data-table', 'charts', 'dashboard'],
  Data: ['data-engine', 'open-large-csv', 'vs-tanstack-table'],
  AI: ['ai'],
};
export function packageFor(route: Route): Section {
  if (isComponentName(route)) return ({ ui: 'UI', data: 'Data', ai: 'AI' } as const)[packageOfEntry(componentDocs[route].entry)];
  if ((aiGuideNames as string[]).includes(route)) return 'AI';
  if (route === 'data-engine') return 'Data';
  if (route === 'open-large-csv' || route === 'vs-tanstack-table') return 'Data';
  return ['components', 'charts', 'dashboard', 'data-table'].includes(route) ? 'UI' : 'Core';
}
function category(route: Route) {
  if (isHookName(route)) return catalog[route].group;
  if (isComponentName(route)) return componentDocs[route].group;
  if ((agentDocNames as string[]).includes(route)) return 'Docs for agents';
  if ((projectToolNames as string[]).includes(route)) return 'Project tools';
  return '';
}
const groupsByPackage: Record<Section, Array<{ group: string; items: string[] }>> = {
  Core: [
    ...groups.map(group => ({group, items: names.filter(n => catalog[n].group === group) as string[]})),
    { group: 'Project tools', items: projectToolNames },
  ],
  UI: componentGroups.filter(g => g !== 'Data hooks' && !aiGroups.includes(g)).map(group => ({group, items: componentNames.filter(n => componentDocs[n].group === group)})),
  Data: [{ group: 'Data hooks', items: componentNames.filter(n => componentDocs[n].entry === 'data') }],
  AI: [
    ...aiGroups.map(group => ({group, items: componentNames.filter(n => componentDocs[n].group === group) })),
    { group: 'Docs for agents', items: agentDocNames },
  ],
};
interface Props {
  route: Route;
  open: boolean;
  modal: boolean;
  asideRef: (node: HTMLElement | null) => void;
  onClose: () => void;
  find: () => void;
}
export function Sidebar({ route, open, modal, asideRef, onClose, find }: Props) {
  const [tab, setTab] = useState(() => packageFor(route));
  /** Where each package's list was scrolled to, so switching back returns there. */
  const scrolls = useRef<Partial<Record<Section, number>>>({});
  // The server cannot know the keyboard, so the Mac sign is drawn first and corrected in the browser.
  const [modifier, setModifier] = useState('⌘');
  useEffect(() => { if (!/Mac|iPhone|iPad/.test(navigator.platform)) setModifier('Ctrl'); }, []);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const source = history.state?.section;
    setTab(sections.find(item => item === source) ?? packageFor(route));
    const group = category(route);
    if (group) setExpanded(prev => ({ ...prev, [group]: true }));
  }, [route]);
  useEffect(() => {
    const active = document.querySelector<HTMLElement>('#hooks [aria-current]');
    if (active?.offsetHeight) active.scrollIntoView({block: 'nearest'});
  }, [route, tab, open]);

  useEffect(() => {
    if (route !== '') return;
    const follow = (event: Event) => {
      const next = sections.find(item => item === (event as CustomEvent).detail) ?? 'Core';
      if (next === tab) return;
      const aside = document.getElementById('hooks');
      if (aside) scrolls.current[tab] = aside.scrollTop;
      setTab(next);
      requestAnimationFrame(() => aside?.scrollTo(0, scrolls.current[next] ?? 0));
    };
    window.addEventListener('hooklink:slide-changed', follow);
    return () => window.removeEventListener('hooklink:slide-changed', follow);
  }, [route, tab]);

  const link = (to: Route, title: string) =>
    <Link key={to} to={to} section={tab} aria-current={route === to ? 'page' : undefined} onClick={onClose}>{title}</Link>;
  const guide = (to: GuideName) => link(to, guides[to].title);
  return (
    <aside id="hooks" ref={asideRef} className={open ? 'open' : undefined}
      role={modal ? 'dialog' : undefined} aria-modal={modal || undefined} aria-label="Documentation">
      <div className="search-panel">
        <button className="close-menu" onClick={onClose}>Close menu</button>
        <button className="find-doc" onClick={find} aria-haspopup="dialog"><Icon id="search"/>Search docs <kbd>{modifier} K</kbd></button>
        <div className="package-tabs" role="group" aria-label="Package">
          {sections.map(item => <button key={item} data-package={item} aria-pressed={tab === item} onClick={e => {
            const aside = e.currentTarget.closest('aside');
            if (aside) scrolls.current[tab] = aside.scrollTop;
            setTab(item);
            if (route === '') window.dispatchEvent(new CustomEvent('hooklink:show-package', { detail: item }));
            // After the other list is shown, so it is tall enough to scroll.
            requestAnimationFrame(() => aside?.scrollTo(0, scrolls.current[item] ?? 0));
          }}>{item}</button>)}
        </div>
      </div>
      <div className="drawer-links"><a href={REPOSITORY}>GitHub</a><a href={NPM_URL}>npm</a></div>
      {sections.map(section => (
        <nav key={section} data-package={section} hidden={section !== tab} aria-label={section + ' documentation'}>
          <div className="guide-list">
            <h2>Guides</h2>
            {topics[section].map(guide)}
          </div>
          <h2>{section === 'UI' ? 'Components' : section === 'AI' ? 'Pieces' : 'Hooks'}</h2>
          {groupsByPackage[section].map(({group,items},index) => {
            const showing = expanded[group] ?? (category(route) === group || (!category(route) && index === 0));
            const id = 'group-' + section + index;
            return (
              <div className="nav-section" key={group}>
                <button aria-expanded={showing} aria-controls={id} onClick={() => setExpanded(prev => ({...prev, [group]: !showing}))}>
                  <Icon id="down"/>{group}<span>{items.filter(name => name !== 'FormPathError').length}</span>
                </button>
                <div hidden={!showing} id={id}>{items.map(name => link(name as Route, isGuideName(name) ? guides[name].title : name))}</div>
              </div>
            );
          })}
        </nav>
      ))}
      <nav aria-label="Releases" className="guide-list release-list">
        <h2>Releases</h2>
        {guide('whats-new')}{guide('versions')}{guide('changelog')}{guide('stability')}
      </nav>
    </aside>
  );
}
