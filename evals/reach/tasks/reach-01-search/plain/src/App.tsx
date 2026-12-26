import { useEffect, useState } from 'react';

const products = Array.from({ length: 200 }, (_, i) => ({ id: i, name: `Product ${i}` }));

export function App() {
  const [query, setQuery] = useState('');
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setSettled(query), 250);
    return () => clearTimeout(id);
  }, [query]);
  const shown = products.filter((p) => p.name.toLowerCase().includes(settled.toLowerCase()));
  return (
    <main>
      <label>
        Search <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <ul>{shown.map((p) => <li key={p.id}>{p.name}</li>)}</ul>
    </main>
  );
}
