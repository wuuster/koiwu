// fromAISDK against the real AI SDK: `streamText` on a mock model, sent through `useChat`, shown by MessageList.
// The SDK is a development dependency only; the package itself imports nothing from it.
import { useChat } from '@ai-sdk/react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import {
  convertToModelMessages,
  lastAssistantMessageIsCompleteWithApprovalResponses,
  simulateReadableStream,
  streamText,
  tool,
  toUIMessageStream,
  type ChatTransport,
  type UIMessage,
} from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { fromAISDK, statusFromAISDK } from './fromAISDK';
import { MessageList, type MessageToolCall } from './MessageList';

const usage = { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } };
type Part = Record<string, unknown>;
const say = (text: string): Part[] => [{ type: 'text-start', id: text }, { type: 'text-delta', id: text, delta: text }, { type: 'text-end', id: text }];
const call = (input: object): Part => ({ type: 'tool-call', toolCallId: 'call-1', toolName: 'delete_file', input: JSON.stringify(input) });
const turn = (parts: Part[], reason: 'stop' | 'tool-calls') => ({
  stream: simulateReadableStream({ chunks: [{ type: 'stream-start', warnings: [] }, ...parts, { type: 'finish', finishReason: { unified: reason, raw: reason }, usage }] as never[] }),
});

/** A server and `useChat` in one: the transport runs `streamText` the way an API route does. */
function setup(execute: (input: { path: string }) => Promise<string>) {
  let turns = 0;
  const model = new MockLanguageModelV4({
    doStream: (async () =>
      turns++ === 0 ? turn([...say('I can remove it. '), call({ path: 'q3.pdf' })], 'tool-calls') : turn(say('That is settled.'), 'stop')) as never,
  });
  const tools = { delete_file: tool({ inputSchema: z.object({ path: z.string() }), execute }) };
  const transport: ChatTransport<UIMessage> = {
    sendMessages: async ({ messages }) => {
      const result = streamText({ model, tools, toolApproval: { delete_file: 'user-approval' }, messages: await convertToModelMessages(messages, { tools }) });
      return toUIMessageStream({ stream: result.stream, tools, originalMessages: messages, onError: () => 'The disk is read only.' });
    },
    reconnectToStream: async () => null,
  };
  const seen: string[] = [];
  function Chat() {
    const { messages, status, sendMessage, addToolApprovalResponse } = useChat({ transport, sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithApprovalResponses });
    for (const part of messages.flatMap((m) => m.parts)) {
      if (part.type === 'tool-delete_file' && seen.at(-1) !== part.state) seen.push(part.state);
    }
    const answer = (approved: boolean) => (c: MessageToolCall) => void addToolApprovalResponse({ id: c.approvalId!, approved });
    return (
      <>
        <button type="button" onClick={() => void sendMessage({ text: 'Tidy up' })}>
          Send
        </button>
        <output>{status}</output>
        <MessageList messages={fromAISDK(messages)} status={statusFromAISDK(status)} onApprove={answer(true)} onDeny={answer(false)} />
      </>
    );
  }
  render(<Chat />);
  return { seen };
}

const state = () => document.querySelector('[data-hl="tool-call"]')?.getAttribute('data-hl-state');

async function ask() {
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Send' })));
  await waitFor(() => expect(state()).toBe('awaiting-approval'));
}

describe('with the AI SDK', () => {
  it('shows the request, runs the tool once approved and shows the result', async () => {
    const execute = vi.fn(async () => 'deleted');
    const { seen } = setup(execute);
    await ask();
    expect(document.body.textContent).toContain('I can remove it.');
    expect(document.body.textContent).toContain('q3.pdf');
    expect(execute).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /^approve/i }));
    await waitFor(() => expect(state()).toBe('done'));
    await waitFor(() => expect(document.body.textContent).toContain('That is settled.'));
    expect(execute).toHaveBeenCalledTimes(1);
    expect(seen).toContain('approval-requested');
  });

  it('runs nothing when denied, and stays denied through the reply', async () => {
    const execute = vi.fn(async () => 'deleted');
    const { seen } = setup(execute);
    await ask();
    fireEvent.click(screen.getByRole('button', { name: /^deny/i }));
    await waitFor(() => expect(document.body.textContent).toContain('That is settled.'));
    expect(state()).toBe('denied');
    expect(execute).not.toHaveBeenCalled();
    expect(seen.at(-1)).toBe('output-denied');
  });

  it('shows a tool that failed', async () => {
    setup(async () => {
      throw new Error('EROFS');
    });
    await ask();
    fireEvent.click(screen.getByRole('button', { name: /^approve/i }));
    await waitFor(() => expect(state()).toBe('error'));
    expect(document.querySelector('[data-hl-part="error"]')!.textContent).toBe('The disk is read only.');
  });
});
