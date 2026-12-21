import { useEffect, useState } from 'react';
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

  const next = theme === 'dark' ? 'light' : 'dark';
  const label = next === 'light' ? 'Switch to light mode' : 'Switch to purple mode';
  return (
    <div className="appearance">
      <div role="group" aria-label="Text size" className="type-controls">
        <button aria-label="Decrease text size" title="Decrease text size" disabled={size <= 80} onClick={() => change(theme, size - 10)}><Icon id="minus" /></button>
        <button aria-label={`Text size ${size}%, reset to 100%`} title="Reset text size" onClick={() => change(theme, 100)}>
          <span aria-live="polite" aria-atomic="true">{size}%</span>
        </button>
        <button aria-label="Increase text size" title="Increase text size" disabled={size >= 150} onClick={() => change(theme, size + 10)}><Icon id="plus" /></button>
      </div>
      <button className="theme-button" aria-label={label} title={label} onClick={() => change(next, size)}>
        <Icon id={next === 'light' ? 'sun' : 'moon'} />
      </button>
    </div>
  );
}
