import { hydrateRoot, createRoot } from 'react-dom/client';
import { App } from './App';
import { startAnalytics } from './analytics';
import './styles.css';
import './experience.css';
import './tokens.css';
import './typography.css';

const root = document.getElementById('root')!;

// The published pages arrive already drawn, so the page is made interactive in place.
// The single-file build and the dev server start empty and draw everything.
if (root.hasChildNodes()) hydrateRoot(root, <App />);
else createRoot(root).render(<App />);

startAnalytics();
