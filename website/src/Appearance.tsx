import { useEffect, useRef, useState } from 'react';
import { Icon } from './Controls';

type Theme = 'dark' | 'light';

export function Appearance() {
  // Match the prerender on first render. The head script has already styled the page.
  const [theme, setTheme] = useState<Theme>('dark');
  const [size, setSize] = useState(100);
  useEffect(() => {
    setTheme(document.documentElement.dataset.hlTheme === 'light' ? 'light' : 'dark');
    setSize(parseInt(document.documentElement.style.fontSize, 10) || 100);
  }, []);

  function change(nextTheme: Theme, nextSize: number) {
    setTheme(nextTheme);
    setSize(nextSize);
    const root = document.documentElement;
    root.dataset.hlTheme = nextTheme;
    root.style.fontSize = nextSize + '%';
    root.style.setProperty('--scale', String(nextSize / 100));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', nextTheme === 'light' ? '#f8f8fd' : '#090a10');
    try {
      localStorage.setItem('hooklink:appearance', JSON.stringify({ theme: nextTheme, size: nextSize }));
    } catch {
      // Settings still work for this visit when storage is blocked.
    }
  }

  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss, true);
    document.addEventListener('focusin', dismiss, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss, true);
      document.removeEventListener('focusin', dismiss, true);
    };
  }, [open]);

  return (
    <div className="appearance" ref={root} onKeyDown={event => {
      if (open && event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button ref={trigger} className="theme-button" aria-label="Settings" title="Settings"
        aria-expanded={open} aria-controls="display-settings" onClick={() => setOpen(!open)}>
        <Icon id="settings" />
      </button>
      <div id="display-settings" className="display-settings" hidden={!open}>
        <div className="setting-row">
          <span>Theme</span>
          <div role="group" aria-label="Theme" className="type-controls">
            {(['dark', 'light'] as const).map(mode => (
              <button key={mode} aria-pressed={theme === mode} onClick={() => change(mode, size)}>
                <Icon id={mode === 'dark' ? 'moon' : 'sun'} />
                {mode === 'dark' ? 'Dark' : 'Light'}
              </button>
            ))}
          </div>
        </div>
        <div className="setting-row">
          <span>Zoom</span>
          <div role="group" aria-label="Text size" className="type-controls">
            <button aria-label="Decrease text size" title="Decrease text size" disabled={size <= 80} onClick={() => change(theme, size - 10)}><Icon id="minus" /></button>
            <button aria-label={`Text size ${size}%, reset to 100%`} title="Reset text size" onClick={() => change(theme, 100)}>
              <span aria-live="polite" aria-atomic="true">{size}%</span>
            </button>
            <button aria-label="Increase text size" title="Increase text size" disabled={size >= 150} onClick={() => change(theme, size + 10)}><Icon id="plus" /></button>
          </div>
        </div>
      </div>
    </div>
  );
}
