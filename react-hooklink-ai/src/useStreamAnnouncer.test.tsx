import { act, render } from '@testing-library/react';
import { StrictMode, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bytes, scriptedStream, type ScriptStep } from './test-support/stream';
import { useStreamAnnouncer, type StreamStatus } from './useStreamAnnouncer';

// Every message put into a live region, in order.
function listen() {
  const heard: string[] = [];
  const watch = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        const region = record.target as Element;
        if (region.matches?.('[role="status"], [role="alert"]') && node.textContent) heard.push(`${region.getAttribute('role') === 'alert' ? '!' : ''}${node.textContent}`);
      }
    }
  });
  watch.observe(document.body, { subtree: true, childList: true });
  return { heard, stop: () => watch.disconnect() };
}

function Answer({ steps, mode, signal }: { steps: ScriptStep[]; mode?: 'sentence' | 'end'; signal?: AbortSignal }) {
  const [text, setText] = useState('');
  const [status, setStatus] = useState<StreamStatus>('idle');
  useEffect(() => {
    let stale = false;
    const reader = scriptedStream(steps, signal).getReader();
    const decoder = new TextDecoder();
    void (async () => {
      setStatus('streaming');
      let all = '';
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (stale) return;
          if (done) break;
          all += decoder.decode(value, { stream: true });
          setText(all);
        }
        setStatus('done');
      } catch {
        if (!stale) setStatus('error');
      }
    })();
    return () => {
      stale = true;
      void reader.cancel().catch(() => {});
    };
  }, [steps, signal]);
  useStreamAnnouncer(text, { status, mode });
  return <p>{text}</p>;
}

const chunks = (parts: string[], after = 100): ScriptStep[] => parts.map((part) => ({ after, bytes: bytes(part) }));
const run = async (ms: number) => {
  for (let i = 0; i < ms; i += 50) await act(() => vi.advanceTimersByTimeAsync(50));
};

let live: ReturnType<typeof listen>;
beforeEach(() => {
  vi.useFakeTimers();
  live = listen();
});
afterEach(() => {
  live.stop();
  vi.useRealTimers();
});

describe('useStreamAnnouncer', () => {
  it('speaks whole sentences, not tokens, then that it finished', async () => {
    render(<Answer steps={chunks(['The ', 'total is 3', '.5 today. ', 'It ', 'rose', '.'])} />);
    await run(1000);
    expect(live.heard).toEqual(['The total is 3.5 today.', 'It rose.', 'Answer finished']);
  });

  it('can speak once, at the end', async () => {
    render(<Answer mode="end" steps={chunks(['One. ', 'Two. ', 'Three.'])} />);
    await run(250);
    expect(live.heard).toEqual([]);
    await run(500);
    expect(live.heard).toEqual(['One. Two. Three.']);
  });

  it('waits out a stall and joins a character split between chunks', async () => {
    const euro = bytes('Cost: 5 € now.');
    render(<Answer steps={[{ after: 100, bytes: euro.slice(0, 9) }, { after: 5000, bytes: euro.slice(9) }]} />);
    await run(2000);
    expect(live.heard).toEqual([]);
    await run(4000);
    expect(live.heard).toEqual(['Cost: 5 € now.', 'Answer finished']);
  });

  it('ends a sentence at a new line and at CJK punctuation', async () => {
    render(<Answer steps={chunks(['First line\n', '二つ目。', 'rest'])} />);
    await run(600);
    expect(live.heard).toEqual(['First line', '二つ目。', 'rest', 'Answer finished']);
  });

  it('announces a failure assertively, after what was already said', async () => {
    render(<Answer steps={[...chunks(['It began. ', 'Then']), { after: 100, fail: 'lost' }]} />);
    await run(600);
    expect(live.heard).toEqual(['It began.', '!The answer failed']);
  });

  it('speaks an aborted stream as a failure, not as finished', async () => {
    const stop = new AbortController();
    render(<Answer signal={stop.signal} steps={chunks(['One. ', 'Two', ' and. '])} />);
    await run(200);
    act(() => stop.abort());
    await run(400);
    expect(live.heard).toEqual(['One.', '!The answer failed']);
  });

  it('says each sentence once in StrictMode', async () => {
    render(
      <StrictMode>
        <Answer steps={chunks(['One. ', 'Two.'])} />
      </StrictMode>,
    );
    await run(600);
    expect(live.heard).toEqual(['One.', 'Two.', 'Answer finished']);
  });

  it('stays quiet about an answer that was finished before it mounted', async () => {
    function Old() {
      useStreamAnnouncer('Yesterday. ', { status: 'done' });
      return null;
    }
    render(<Old />);
    await run(300);
    expect(live.heard).toEqual([]);
  });

  it('starts over for the next answer', async () => {
    const hook = (text: string, status: StreamStatus) => <Say text={text} status={status} />;
    function Say({ text, status }: { text: string; status: StreamStatus }) {
      useStreamAnnouncer(text, { status, doneMessage: '' });
      return null;
    }
    const view = render(hook('', 'idle'));
    for (const [text, status] of [['A. ', 'streaming'], ['A. ', 'done'], ['', 'streaming'], ['A. ', 'streaming'], ['B. ', 'streaming']] as const) {
      view.rerender(hook(text, status));
      await run(100);
    }
    expect(live.heard).toEqual(['A.', 'A.', 'B.']);
  });
});
