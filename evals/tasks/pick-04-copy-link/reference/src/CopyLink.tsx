import { useClipboard } from '@koiwu/react-hooklink';

export function CopyLink({ url }: { url: string }) {
  const { copy, copied, error } = useClipboard();
  return <button onClick={() => void copy(url)}>{copied ? 'Copied' : error ? 'Could not copy' : 'Copy link'}</button>;
}
