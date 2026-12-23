import type { ReactNode } from 'react';
import { useStreamAnnouncer, type StreamAnnouncerOptions } from './useStreamAnnouncer';

export interface StreamingTextProps extends Omit<StreamAnnouncerOptions, 'mode'> {
  text: string;
  /** How screen readers hear it: by sentence, once at the end, or `'off'` when something else announces it. */
  announce?: 'sentence' | 'end' | 'off';
  /** Draws the text your way, such as from Markdown. Plain text by default, never markup from the model. */
  render?: (text: string) => ReactNode;
  className?: string;
}

/**
 * Text that arrives in pieces, shown as it comes and spoken in whole sentences.
 *
 * @see node_modules/@koiwu/react-hooklink-ai/docs/streaming-text.md
 */
export function StreamingText({ text, status, announce = 'sentence', render, className, ...options }: StreamingTextProps) {
  // With 'off' the hook is told the answer is idle, so it says nothing.
  useStreamAnnouncer(text, { ...options, status: announce === 'off' ? 'idle' : status, mode: announce === 'end' ? 'end' : 'sentence' });
  return (
    <div className={className} data-hl="streaming-text" data-hl-state={status} aria-busy={status === 'streaming' || undefined}>
      {render ? render(text) : text}
    </div>
  );
}
