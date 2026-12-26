import { useState } from 'react';
import { SearchField } from '@koiwu/react-hooklink-ui/forms';
import '@koiwu/react-hooklink-ui/forms.css'; // once, at the app's root

export default function OrderSearch() {
  const [query, setQuery] = useState('');
  return (
    <>
      <SearchField label="Search orders" onSearch={setQuery} />
      <p>{query ? `Results for ${query}` : 'All orders'}</p>
    </>
  );
}
