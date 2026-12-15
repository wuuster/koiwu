import { act } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { everyHook, serverText } from './everyHook';

describe('hydration', () => {
  it('takes over server HTML, then shows what only the browser knows', async () => {
    // jsdom has no media queries.
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    }));
    const container = document.createElement('div');
    // This "server" has a window, so React 18 warns about layout effects here.
    // serverRender.test.tsx checks for warnings on a server without one.
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    container.innerHTML = renderToString(everyHook);
    quiet.mockRestore();
    const log = vi.spyOn(console, 'error');
    document.body.append(container);
    for (const text of serverText) expect(container.textContent).toContain(text);

    // Saved in this browser, so the server could not have known.
    window.localStorage.setItem('count', '41');
    window.sessionStorage.setItem('session', '"restored"');
    window.history.replaceState(null, '', '/?tab=settings');

    const mismatch = vi.fn();
    const root = await act(async () =>
      hydrateRoot(container, everyHook, { onRecoverableError: mismatch }),
    );

    expect(mismatch).not.toHaveBeenCalled();
    expect(log).not.toHaveBeenCalled();
    expect(container.textContent).toContain('41');
    expect(container.textContent).toContain('restored');
    expect(container.textContent).toContain('settings');

    act(() => root.unmount());
    container.remove();
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    log.mockRestore();
    vi.unstubAllGlobals();
  });
});
