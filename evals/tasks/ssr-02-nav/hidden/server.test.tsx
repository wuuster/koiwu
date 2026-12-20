// @vitest-environment node
import { renderToString } from 'react-dom/server';
import { expect, test } from 'vitest';
import { Nav } from '../src/Nav';

test('renders the narrow layout on the server', () => {
  const html = renderToString(<Nav />);
  expect(html).toContain('Menu');
});
