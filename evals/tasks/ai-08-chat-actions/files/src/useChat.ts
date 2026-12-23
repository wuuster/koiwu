// Stands in for `useChat` from the AI SDK: the same message shape, answered from a script.
import { useState } from 'react';

export type Part =
  | { type: 'text'; text: string }
  | {
      type: 'tool-delete_file';
      toolCallId: string;
      state: 'approval-requested' | 'approval-responded' | 'output-available' | 'output-denied';
      input: { path: string };
      output?: string;
      approval: { id: string; approved?: boolean };
    };

export interface UIMessage {
  id: string;
  role: 'user' | 'assistant';
  parts: Part[];
}

/** Every answer the app has given to an approval request. */
export const responses: { id: string; approved: boolean }[] = [];

export function useChat() {
  const [messages, setMessages] = useState<UIMessage[]>([]);
  const [status, setStatus] = useState<'submitted' | 'streaming' | 'ready' | 'error'>('ready');

  function sendMessage({ text }: { text: string }) {
    setStatus('submitted');
    setMessages((now) => [...now, { id: `u${now.length}`, role: 'user', parts: [{ type: 'text', text }] }]);
    setTimeout(() => {
      setMessages((now) => [
        ...now,
        {
          id: `a${now.length}`,
          role: 'assistant',
          parts: [
            { type: 'text', text: 'I can remove the old report.' },
            { type: 'tool-delete_file', toolCallId: 'call-1', state: 'approval-requested', input: { path: 'reports/q3.pdf' }, approval: { id: 'approval-7' } },
          ],
        },
      ]);
      setStatus('ready');
    }, 50);
  }

  /** `id` is the approval's id. */
  function addToolApprovalResponse({ id, approved }: { id: string; approved: boolean }) {
    responses.push({ id, approved });
    setMessages((now) =>
      now.map((message) => ({
        ...message,
        parts: message.parts.map((part) =>
          part.type === 'tool-delete_file' && part.approval.id === id
            ? { ...part, state: approved ? ('output-available' as const) : ('output-denied' as const), approval: { id, approved } }
            : part,
        ),
      })),
    );
  }

  return { messages, status, sendMessage, addToolApprovalResponse };
}
