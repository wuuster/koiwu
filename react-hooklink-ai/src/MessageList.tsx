import { useState, type ReactNode } from 'react';
import { useAnnouncer } from '@koiwu/react-hooklink';
import { StreamingText } from './StreamingText';
import { ToolCall, type ToolCallData } from './ToolCall';
import { useStickToBottom } from './useStickToBottom';
import type { StreamStatus } from './useStreamAnnouncer';

export interface MessageToolCall extends ToolCallData {
  id: string;
  /** What to approve or deny by, when the client gives approvals their own id. */
  approvalId?: string;
}

export type MessagePart = { type: 'text'; text: string } | { type: 'tool'; call: MessageToolCall };

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  parts: MessagePart[];
}

export interface MessageListLabels {
  list: string;
  latest: string;
  error: string;
  roles: Record<Message['role'], string>;
}

const LABELS: MessageListLabels = {
  list: 'Conversation',
  latest: 'Jump to latest',
  error: 'The answer failed',
  roles: { user: 'You', assistant: 'Assistant', system: 'System' },
};

export interface MessageListProps {
  messages: readonly Message[];
  /** The state of the last assistant message. */
  status?: StreamStatus;
  announce?: 'sentence' | 'end' | 'off';
  /** Said after an answer, such as "Answer stopped" once the person has stopped it. */
  doneMessage?: string;
  onApprove?: (call: MessageToolCall) => void;
  onDeny?: (call: MessageToolCall, reason?: string) => void;
  describe?: (call: MessageToolCall) => string;
  /** Draws a message's text your way, such as from Markdown. */
  renderText?: (text: string, message: Message) => ReactNode;
  /** System messages are instructions to the model and are left out unless asked for. */
  showSystem?: boolean;
  /** Any of the words, including only some of the roles. */
  labels?: Partial<Omit<MessageListLabels, 'roles'>> & { roles?: Partial<MessageListLabels['roles']> };
  className?: string;
}

/**
 * A conversation: messages named by who wrote them, an answer spoken in sentences, tool calls with their
 * approval step, and a list that follows new text until the person scrolls up. It holds no messages itself.
 *
 * Give its element a height, or it has nothing to scroll in.
 *
 * @see node_modules/@koiwu/react-hooklink-ai/docs/message-list.md
 */
export function MessageList({ messages, status = 'idle', announce = 'sentence', doneMessage, onApprove, onDeny, describe, renderText, showSystem = false, labels, className }: MessageListProps) {
  const { ref, atBottom, scrollToBottom } = useStickToBottom();
  // Held so that the live region is in the page before anything has to be said in it.
  useAnnouncer();
  const roles = { ...LABELS.roles, ...labels?.roles };
  const shown = showSystem ? messages : messages.filter((m) => m.role !== 'system');
  const last = shown.at(-1);
  const answering = last?.role === 'assistant' ? last : undefined;
  // Text can arrive already finished, in one update with the tool call after it. It is new, and so to be
  // spoken, when it was not there at the start and belongs to the answer seen streaming.
  const [atStart] = useState(() => new Map(messages.map((m) => [m.id, m.parts.length])));
  const [since, setSince] = useState<string | null>(null);
  // A new answer can be asked for before its message is added: the finished one is not read out again.
  const shownNow = answering ? JSON.stringify([answering.id, answering.parts.map((p) => (p.type === 'text' ? p.text : p.call.id))]) : '';
  const [finished, setFinished] = useState(status === 'streaming' ? '' : shownNow);
  if (status !== 'streaming' && finished !== shownNow) setFinished(shownNow);
  const stale = status === 'streaming' && shownNow !== '' && finished === shownNow;
  if (status === 'streaming' && !stale && since !== (last?.id ?? '')) setSince(last?.id ?? '');
  const streamed = status === 'streaming' || (status === 'done' && (since === last?.id || since === (shown.at(-2)?.id ?? '')));
  return (
    <div className={className} data-hl="message-list">
      {/* Focusable so that the keyboard can scroll it. It is not a live region: that would read every token. */}
      <div ref={ref} role="region" aria-label={labels?.list ?? LABELS.list} tabIndex={0} data-hl-part="scroll">
        <ol data-hl-part="messages">
          {shown.map((message) => (
            <li key={message.id} data-hl-part="message" data-hl-role={message.role}>
              <p data-hl-part="author">{roles[message.role]}</p>
              {message.parts.map((part, index) => {
                if (part.type === 'tool') {
                  const { call } = part;
                  return (
                    <ToolCall
                      key={`tool-${call.id}`}
                      call={call}
                      describe={describe}
                      onApprove={onApprove && (() => onApprove(call))}
                      onDeny={onDeny && ((reason) => onDeny(call, reason))}
                    />
                  );
                }
                // Only the answer being written is spoken. Text followed by another part is finished, so what
                // is left of it is said then, without saying that the whole answer is.
                const last = index === message.parts.length - 1;
                const said = message !== answering || status === 'idle' || stale ? 'idle' : last ? status : 'done';
                return (
                  <StreamingText
                    key={`text-${index}`}
                    text={part.text}
                    status={said}
                    fromStart={streamed && message === answering && index >= (atStart.get(message.id) ?? 0)}
                    doneMessage={last ? doneMessage : ''}
                    // The row below says it, whether or not any text had arrived.
                    errorMessage=""
                    announce={announce}
                    render={renderText && ((text) => renderText(text, message))}
                  />
                );
              })}
            </li>
          ))}
        </ol>
        {status === 'error' && (
          <p role={announce === 'off' ? undefined : 'alert'} data-hl-part="error">
            {labels?.error ?? LABELS.error}
          </p>
        )}
      </div>
      {!atBottom && (
        <button
          type="button"
          data-hl-part="latest"
          onClick={(event) => {
            scrollToBottom();
            // The button goes away, so focus moves to the list instead of dropping to the page.
            (event.currentTarget.previousElementSibling as HTMLElement).focus({ preventScroll: true });
          }}
        >
          {labels?.latest ?? LABELS.latest}
        </button>
      )}
    </div>
  );
}
