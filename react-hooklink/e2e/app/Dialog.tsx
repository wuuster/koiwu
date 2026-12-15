import { useCallback, useEffect, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  useAnnouncer,
  useBoolean,
  useFocusTrap,
  useInert,
  useKeyStroke,
  useScrollLock,
} from '@koiwu/react-hooklink';
import { Styles } from './Styles';

// A modal made of its own component: it is on while it is mounted.
function Second({ onClose }: { onClose: () => void }) {
  // Escape closes the newest modal. The one under it listens only while it is on top.
  useKeyStroke('esc', onClose);
  const trap = useFocusTrap<HTMLDivElement>();
  const inert = useInert<HTMLDivElement>();
  useScrollLock();
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      trap(node);
      inert(node);
    },
    [trap, inert],
  );

  return (
    <div ref={ref} role="dialog" aria-modal="true" aria-label="Second" id="second">
      <input aria-label="Nickname" />
      <button id="close-second" onClick={onClose}>
        Close second
      </button>
    </div>
  );
}

export function Dialog() {
  // The same as the README's modal, with a few extras to poke at.
  const open = useBoolean();
  const second = useBoolean();
  const [removed, setRemoved] = useState(false);
  const [keep, setKeep] = useState<string>();
  const announce = useAnnouncer();
  useScrollLock(open.value);
  useKeyStroke('esc', open.setFalse, { target: second.value ? null : undefined });
  const trap = useFocusTrap<HTMLDivElement>(open.value, { keep });
  const inert = useInert<HTMLDivElement>(open.value, { keep });
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      trap(node);
      inert(node);
    },
    [trap, inert],
  );

  // Lets a test do what a click cannot: close a modal that is inert, change the options of one
  // that is open, and close and open one again with focus moved in between, all in one task.
  useEffect(() => {
    Object.assign(window, {
      closeFirst: open.setFalse,
      closeSecond: second.setFalse,
      setKeep,
      reopenAt: (selector: string) => {
        flushSync(open.setFalse);
        document.querySelector<HTMLElement>(selector)?.focus();
        flushSync(open.setTrue);
      },
    });
  }, [open.setFalse, open.setTrue, second.setFalse]);

  useEffect(() => {
    const direction = new URLSearchParams(location.search).get('dir');
    if (direction) document.documentElement.dir = direction;
  }, []);

  return (
    <>
      <Styles />
      <header>
        <nav aria-label="Site">
          <a href="#main" id="skip">
            Skip to content
          </a>
        </nav>
      </header>
      <main id="main">
        <h1>Dialog</h1>
        <button id="before">Before</button>
        <button id="open" onClick={open.setTrue}>
          Open first
        </button>
        <button id="open-later" onClick={() => setTimeout(open.setTrue, 100)}>
          Open later
        </button>
        <a href="#main" id="link">
          A link
        </a>
        <button id="after">After</button>
        <div style={{ height: 3000 }} />
      </main>
      {open.value && (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="First" id="first">
          <input aria-label="Name" autoFocus />
          {!removed && (
            <button id="remove" onClick={() => setRemoved(true)}>
              Remove me
            </button>
          )}
          <button id="announce" onClick={() => announce('Saved')}>
            Announce
          </button>
          <button id="open-second" onClick={second.setTrue}>
            Open second
          </button>
          <button id="close-first" onClick={open.setFalse}>
            Close first
          </button>
        </div>
      )}
      {second.value && <Second onClose={second.setFalse} />}
    </>
  );
}
