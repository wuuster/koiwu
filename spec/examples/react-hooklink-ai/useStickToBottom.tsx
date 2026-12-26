import { useStickToBottom } from '@koiwu/react-hooklink-ai';

export default function Transcript({ lines = [] }: { lines?: string[] }) {
  const { ref, atBottom, scrollToBottom } = useStickToBottom();
  return (
    <>
      <div ref={ref} tabIndex={0} role="region" aria-label="Conversation" style={{ height: 240, overflow: 'auto' }}>
        {lines.map((line, i) => (
          <p key={i}>{line}</p>
        ))}
      </div>
      {!atBottom && (
        <button type="button" onClick={scrollToBottom}>
          Latest
        </button>
      )}
    </>
  );
}
