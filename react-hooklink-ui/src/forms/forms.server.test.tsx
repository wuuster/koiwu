// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Gallery } from './Gallery';

describe('server rendering', () => {
  it('renders every component without a browser or warnings', () => {
    const log = vi.spyOn(console, 'error');
    expect(typeof window).toBe('undefined');
    const html = renderToString(<Gallery />);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();

    // The thumb of a StateSwitch is placed by attributes, so the server's HTML needs no style attribute.
    expect(html).not.toContain('style=');
    expect(html).toContain('data-hl="state-switch"');
    expect(html).toContain('data-count="3"');
    expect(html).toContain('data-index="1"');
    for (const part of ['label', 'hint', 'error', 'input', 'textarea', 'select', 'track', 'thumb', 'toggle', 'option', 'search', 'currency-box', 'slider', 'output', 'combobox', 'listbox', 'dropzone', 'button', 'bar', 'marker', 'popup']) expect(html, part).toContain(`data-hl-part="${part}"`);
  });
});
