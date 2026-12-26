import { StreamingText, useTextStream } from '@koiwu/react-hooklink-ai';
import '@koiwu/react-hooklink-ai/styles.css'; // once, at the app's root

export default function Answer() {
  const answer = useTextStream();
  return (
    <>
      <button type="button" onClick={() => void answer.start((signal) => fetch('/api/answer', { signal }))}>
        Ask
      </button>
      {/* It announces the text itself, so don't also call useStreamAnnouncer. */}
      <StreamingText text={answer.text} status={answer.status} />
    </>
  );
}
