import { useLocalStorage } from '@koiwu/react-hooklink';

export function Stored() {
  const [visits, setVisits, forget] = useLocalStorage('visits', 0);

  return (
    <>
      <p id="value">{visits}</p>
      <button onClick={() => setVisits((count) => count + 1)}>add</button>
      <button onClick={forget}>forget</button>
    </>
  );
}
