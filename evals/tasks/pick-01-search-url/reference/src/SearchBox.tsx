import { useEffect, useState } from 'react';
import { useDebounce, useEventCallback, useURLState } from '@koiwu/react-hooklink';

export function SearchBox({ onSearch }: { onSearch: (query: string) => void }) {
  const [saved, setSaved] = useURLState('q', '');
  const [text, setText] = useState(saved);
  const query = useDebounce(text, 300);
  const search = useEventCallback(onSearch);

  useEffect(() => {
    setSaved(query);
    search(query);
  }, [query, setSaved, search]);

  return (
    <label>
      Search
      <input value={text} onChange={(event) => setText(event.target.value)} />
    </label>
  );
}
