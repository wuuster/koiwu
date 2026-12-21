import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useFocusTrap, useInert, useRestoreFocus, useScrollLock } from '@koiwu/react-hooklink';
import { Icon } from './Controls';

const Editor = lazy(() => import('./Editor'));

export function Edit({ code, name }: { code: string; name: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [active, setActive] = useState(false);
  return <>
    <button className="edit-source" title="Edit this example" aria-label="Edit this example" onClick={() => {
      setActive(true);
      dialog.current?.showModal();
    }}><Icon id="edit"/><span>Edit</span></button>
    <dialog className="editor" aria-label={name + ' editor'} ref={dialog} onClose={() => setActive(false)}>
      {active && <>
        <div className="editor-top">
          <strong>{name}</strong>
          <button aria-label="Close editor" onClick={() => dialog.current?.close()}><Icon id="close"/></button>
        </div>
        <Suspense fallback={<p role="status">Loading the editor…</p>}><Editor name={name} source={code}/></Suspense>
      </>}
    </dialog>
  </>;
}

export function useExpand() {
  const [full, setFull] = useState(false);
  const trap = useFocusTrap<HTMLElement>(full);
  const inert = useInert<HTMLElement>(full);
  useScrollLock(full);
  useRestoreFocus(full);
  useEffect(() => {
    if (!full) return;
    function close(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('dialog[open]')) setFull(false);
    }
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [full]);
  const label = full ? 'Exit fullscreen' : 'Expand example';
  return {
    props: {
      role: full ? 'dialog' : undefined,
      'aria-modal': full || undefined,
      'data-expanded': full || undefined,
      ref: (el: HTMLElement | null) => {trap(el); inert(el);},
    },
    button: <button className="expand" aria-label={label} title={label} onClick={() => setFull(!full)}><Icon id={full ? 'close' : 'expand'}/></button>,
  };
}
