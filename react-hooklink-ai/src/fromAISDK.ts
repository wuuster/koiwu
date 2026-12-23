// The Vercel AI SDK's `useChat` messages, in the shape MessageList and ToolCall take. It reads the
// objects' fields only and imports nothing from the SDK, so this package does not depend on it.
import type { Message, MessagePart, MessageToolCall } from './MessageList';
import type { ToolCallState } from './ToolCall';
import type { StreamStatus } from './useStreamAnnouncer';

/** What of a `UIMessage` is read. The SDK's own type fits it. */
export interface AISDKMessage {
  id: string;
  role: 'system' | 'user' | 'assistant';
  parts: ReadonlyArray<{ type: string }>;
}

export type AISDKStatus = 'submitted' | 'streaming' | 'ready' | 'error';

interface ToolPart {
  type: string;
  toolName?: string;
  toolCallId: string;
  state: string;
  input?: unknown;
  output?: unknown;
  errorText?: string;
  approval?: { id: string; approved?: boolean };
}

function stateOf(part: ToolPart): ToolCallState {
  switch (part.state) {
    case 'input-streaming':
      return 'input-streaming';
    case 'approval-requested':
      return 'awaiting-approval';
    case 'approval-responded':
      return part.approval?.approved ? 'running' : 'denied';
    case 'output-available':
      return 'done';
    case 'output-error':
      return 'error';
    case 'output-denied':
      return 'denied';
    default:
      return 'running';
  }
}

function toPart(part: { type: string }): MessagePart | null {
  if (part.type === 'text') return { type: 'text', text: (part as unknown as { text: string }).text };
  if (part.type !== 'dynamic-tool' && !part.type.startsWith('tool-')) return null;
  const tool = part as ToolPart;
  const call: MessageToolCall = {
    id: tool.toolCallId,
    name: tool.toolName ?? tool.type.slice('tool-'.length),
    state: stateOf(tool),
    input: tool.input,
    output: tool.output,
    error: tool.errorText,
    approvalId: tool.approval?.id,
  };
  return { type: 'tool', call };
}

/**
 * Turns `useChat` messages into the messages `MessageList` shows. Text and tool parts are kept; reasoning,
 * files, sources and data parts are left out.
 *
 * Approve with the call's `approvalId`: `addToolApprovalResponse({ id: call.approvalId, approved: true })`.
 *
 * @see node_modules/@koiwu/react-hooklink-ai/docs/from-ai-sdk.md
 */
export function fromAISDK(messages: readonly AISDKMessage[]): Message[] {
  return messages.map((message) => ({
    id: message.id,
    role: message.role,
    parts: message.parts.map(toPart).filter((part) => part !== null),
  }));
}

/**
 * `useChat`'s status as the stream status the components take.
 *
 * @see node_modules/@koiwu/react-hooklink-ai/docs/from-ai-sdk.md
 */
export function statusFromAISDK(status: AISDKStatus): StreamStatus {
  if (status === 'error') return 'error';
  return status === 'ready' ? 'done' : 'streaming';
}
