// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { useAnnouncer } from './useAnnouncer';

describe('useAnnouncer on the server', () => {
  it('can be called while rendering, and does nothing', () => {
    function Page() {
      const announce = useAnnouncer();
      announce('Hello');
      announce('Careful', 'assertive');
      return <p>rendered</p>;
    }

    expect(typeof document).toBe('undefined');
    expect(renderToString(<Page />)).toContain('rendered');
  });
});
