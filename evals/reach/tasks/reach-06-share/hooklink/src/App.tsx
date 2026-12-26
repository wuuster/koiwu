import { useClipboard } from '@koiwu/react-hooklink';
import '@koiwu/react-hooklink-ui/forms.css';

export function App() {
  const { copy, copied, error } = useClipboard(2000);
  return (
    <p>
      <button type="button" onClick={() => void copy(window.location.href)}>Share</button>
      {copied && ' Copied'}
      {error ? ' Copying is not allowed here.' : null}
    </p>
  );
}
