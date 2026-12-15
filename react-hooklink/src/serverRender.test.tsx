// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { everyHook, serverText } from './everyHook';

describe('server rendering', () => {
  it('renders every hook without a browser or warnings', () => {
    const log = vi.spyOn(console, 'error');
    expect(typeof window).toBe('undefined');

    const html = renderToString(everyHook);

    for (const text of serverText) expect(html).toContain(text);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
