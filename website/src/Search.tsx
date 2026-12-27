import { useEffect, useMemo, useRef, useState } from 'react';
import { catalog, names } from './catalog';
import { componentDocs, componentNames } from './components';
import { guideNames, guides } from './guides';
import { notes } from './hookNotes';
import { samples } from './samples';
import { go } from './router';
import { pages, type Route } from './seo';
import { Icon } from './Controls';
import { packageFor } from './Sidebar';

interface Entry { id: Route; title: string; section: string; text: string }
function buildIndex(examples: Record<string,string>): Entry[] {
  return [
    ...guideNames.map(id => ({ id, title: guides[id].title, section: 'Guide', text: JSON.stringify(guides[id]) })),
    ...names.map(id => ({ id, title: id, section: catalog[id].group, text: JSON.stringify([notes[id],pages[id]]) + samples[id] })),
    ...componentNames.map(id => ({ id, title: id, section: componentDocs[id].group, text: JSON.stringify(componentDocs[id]) + (examples['c-' + id] ?? '') })),
  ];
}
export function Search({ open, onOpen, onClose, onAsk }: {open: boolean; onOpen: () => void; onClose: () => void; onAsk?: (question: string) => void}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [term, setTerm] = useState('');
  const [index, setIndex] = useState(0);
  const [entries, setEntries] = useState<Entry[]>([]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.isComposing || document.querySelector('dialog[open], [aria-modal=true]')) return;
      const typing = (e.target as Element)?.closest('input,textarea,select,[contenteditable=true]');
      if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (!typing && e.key === '/')) {
        e.preventDefault();
        onOpen();
      }
    }
    document.addEventListener('keydown', shortcut);
    return () => document.removeEventListener('keydown', shortcut);
  }, [onOpen]);
  useEffect(() => {
    if (!open) { dialog.current?.close(); return; }
    setIndex(0); setTerm('');
    dialog.current?.showModal();
    dialog.current?.querySelector('input')?.focus();
    if (entries.length === 0) {
      setEntries(buildIndex({}));
      void import('./showcase/samples').then(m => setEntries(buildIndex(m.samples))).catch(() => {});
    }
  }, [open]);
  const results = useMemo(() => {
    const q = term.trim().toLowerCase();
    if (!q) return entries.filter(e => ['getting-started','useForm','createSelectableContext','Combobox','dashboard','benchmarks'].includes(e.id));
    const words = q.split(/\s+/);
    return entries.map(entry => {
      const title = entry.title.toLowerCase();
      const all = [title, entry.section, entry.text].join(' ').toLowerCase();
      return { entry, score: !words.every(w => all.includes(w)) ? 0 : title === q ? 5 : title.startsWith(q) ? 4 : title.includes(q) ? 3 : entry.section.toLowerCase().includes(q) ? 2 : 1 };
    }).filter(r => r.score).sort((a,b) => b.score - a.score).map(r => r.entry);
  }, [entries,term]);
  useEffect(() => { dialog.current?.querySelector('[aria-selected=true]')?.scrollIntoView({block:'nearest'}); }, [index,term]);
  function choose(item: Entry) { dialog.current?.close(); onClose(); go(item.id); }
  return (
    <dialog className="palette" aria-label="Search documentation" ref={dialog} onCancel={onClose}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div>
        <div className="query-bar">
          <Icon id="search"/>
          <input type="search" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-label="Search guides, APIs and code" placeholder="Find a hook, guide or example…"
            aria-controls="results" aria-activedescendant={results.length ? 'result-'+index : undefined}
            value={term} onChange={e => {setTerm(e.target.value); setIndex(0);}}
            onKeyDown={e => {
              if (!results.length || e.nativeEvent.isComposing) return;
              if (e.key === 'Enter' && results[index]) { e.preventDefault(); choose(results[index]); }
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                setIndex((index + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
              }
            }}/>
          <button aria-label="Close search" onClick={onClose}><Icon id="close"/></button>
        </div>
        <p role="status">{!term ? 'Quick links' : results.length ? results.length + ' results' : 'No results. Try “form” or “chart”.'}</p>
        {onAsk && term.trim() && !results.length && <p className="ask-instead"><button type="button" onClick={() => onAsk(term.trim())}><Icon id="ask"/>Ask the docs instead</button></p>}
        <div role="listbox" id="results" aria-label="Search results">
          {results.map((r,i) => <div key={r.id} id={'result-'+i} role="option" aria-selected={i===index}
            onClick={() => choose(r)}><span>{r.title}</span><small>{packageFor(r.id)} · {r.section}</small></div>)}
        </div>
        <div className="search-help">↑ ↓ Navigate &nbsp; · &nbsp; Enter Open &nbsp; · &nbsp; Esc Close</div>
      </div>
    </dialog>
  );
}
