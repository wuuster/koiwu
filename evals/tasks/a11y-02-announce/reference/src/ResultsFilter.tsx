import { useState } from 'react';
import { useAnnouncer } from '@koiwu/react-hooklink';

export function ResultsFilter({ items }: { items: string[] }) {
  const [text, setText] = useState('');
  const announce = useAnnouncer();
  const shown = items.filter((item) => item.toLowerCase().includes(text.toLowerCase()));

  return (
    <>
      <label>
        Filter
        <input
          value={text}
          onChange={(event) => {
            const next = event.target.value;
            setText(next);
            const count = items.filter((item) => item.toLowerCase().includes(next.toLowerCase())).length;
            announce(count === 0 ? 'No results' : count === 1 ? '1 result' : `${count} results`);
          }}
        />
      </label>
      <ul>
        {shown.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </>
  );
}
