import { useClipboard } from '@koiwu/react-hooklink';

export function Clipboard() {
  const { copy, copied, error } = useClipboard(60_000);

  return (
    <>
      <button onClick={() => void copy('copied by a hooklink test')}>copy</button>
      <p id="state">{copied ? 'copied' : error ? 'failed' : 'idle'}</p>
    </>
  );
}
