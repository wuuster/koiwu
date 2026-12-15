import { useState } from 'react';
import { useLocalStorage, usePersistedState } from '@koiwu/react-hooklink';

export function Explicit() {
  // Taken at the start, while the browser allows it, as an app might keep it.
  const [storage] = useState(() => window.localStorage);
  const [named, setNamed] = usePersistedState('draft', 'empty', { storage });
  const [plain, , forget] = useLocalStorage('draft', 'empty');

  return (
    <>
      <p id="named">{named}</p>
      <p id="plain">{plain}</p>
      <button onClick={() => setNamed('draft')}>save</button>
      <button onClick={() => setNamed((current) => current + '!')}>append</button>
      <button onClick={forget}>forget</button>
    </>
  );
}
