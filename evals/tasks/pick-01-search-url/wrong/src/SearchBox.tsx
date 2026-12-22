import { useEffect, useState } from 'react';

// Works, but hand-rolls what the library already has.
export function SearchBox({ onSearch }: { onSearch: (query: string) => void }) {
  const [text, setText] = useState(() => new URLSearchParams(window.location.search).get('q') ?? '');
  useEffect(() => {
    const id = setTimeout(() => {
      const params = new URLSearchParams(window.location.search);
      params.set('q', text);
      window.history.replaceState(null, '', `?${params}`);
      onSearch(text);
    }, 300);
    return () => clearTimeout(id);
  }, [text, onSearch]);
  return (
    <label>
      Search
      <input value={text} onChange={(event) => setText(event.target.value)} />
    </label>
  );
}
