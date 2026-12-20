// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { ThemeLabel } from '../src/ThemeLabel';

test('renders on the server', () => {
  expect(typeof window).toBe('undefined');
  expect(renderToString(<ThemeLabel />).replace(/<!-- -->/g, '')).toContain('Theme: light');
});
