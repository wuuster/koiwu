import { useState } from 'react';
import { useAutoSave } from '@koiwu/react-hooklink';

export function NoteEditor({ save }: { save: (text: string, signal: AbortSignal) => Promise<void> }) {
  const [text, setText] = useState('');
  const { status, flush } = useAutoSave(text, save);

  return (
    <>
      <textarea aria-label="Note" value={text} onChange={(event) => setText(event.target.value)} />
      <p aria-live="polite">{status === 'saving' ? 'Saving…' : status === 'saved' ? 'Saved' : status === 'error' ? 'Not saved' : ''}</p>
      <button type="button" onClick={() => void flush()}>
        Save now
      </button>
    </>
  );
}
