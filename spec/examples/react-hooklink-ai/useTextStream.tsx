import { useTextStream } from '@koiwu/react-hooklink-ai';

export default function Answer() {
  const answer = useTextStream();
  return (
    <>
      <button type="button" onClick={() => void answer.start((signal) => fetch('/api/answer', { method: 'POST', signal }))}>
        Ask
      </button>
      <button type="button" onClick={answer.stop} disabled={answer.status !== 'streaming'}>
        Stop
      </button>
      <p>{answer.text}</p>
      {answer.error && <p role="alert">{answer.error.message}</p>}
    </>
  );
}
