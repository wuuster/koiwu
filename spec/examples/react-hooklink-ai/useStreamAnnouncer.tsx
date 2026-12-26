import { useStreamAnnouncer, useTextStream } from '@koiwu/react-hooklink-ai';

export default function SpokenAnswer() {
  const answer = useTextStream();
  // Screen readers hear whole sentences as they finish, then that the answer is done.
  useStreamAnnouncer(answer.text, { status: answer.status });
  return (
    <>
      <button type="button" onClick={() => void answer.start((signal) => fetch('/api/answer', { signal }))}>
        Ask
      </button>
      <p>{answer.text}</p>
    </>
  );
}
