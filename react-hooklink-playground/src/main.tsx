import '@koiwu/react-hooklink-ui/forms.css';
import '@koiwu/react-hooklink-ui/table.css';
import '@koiwu/react-hooklink-ui/charts.css';
import './styles.css';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Playground } from './Playground';
import { Studio } from './Studio';

const page = () => (location.hash.startsWith('#playground') ? 'playground' : 'studio');

function App() {
  const [current, setCurrent] = useState(page);
  useEffect(() => {
    const update = () => setCurrent(page());
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  return (
    <>
      <header>
        <strong>Hooklink</strong>
        <nav aria-label="Pages">
          <a href="#studio" aria-current={current === 'studio' ? 'page' : undefined}>Theme studio</a>
          <a href="#playground" aria-current={current === 'playground' ? 'page' : undefined}>Data Playground</a>
        </nav>
      </header>
      <main>{current === 'studio' ? <Studio /> : <Playground />}</main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
