import { useCallback, useEffect, useRef, useState } from 'react';
import type { DataSource } from '@koiwu/react-hooklink-data';
import { queryTool, validateQuery, type DataQuery, type DataQueryTool } from './query';
import { runQuery, type DataAnswer } from './run';

export interface DataAnswerRequest {
  /** Offer this tool to your model, and return the input it calls it with. */
  tool: DataQueryTool;
  question: string;
  signal: AbortSignal;
}

export interface DataAnswerOptions {
  /** Your model call. Return the tool's input, or `null` if the model did not call it. */
  model: (request: DataAnswerRequest) => Promise<unknown>;
  /** The most groups an answer lists. */
  maxGroups?: number;
}

export interface UseDataAnswer {
  ask: (question: string) => Promise<void>;
  reset: () => void;
  status: 'idle' | 'asking' | 'done' | 'error';
  /** The checked query, to show the person what was computed. */
  query: DataQuery | null;
  answer: DataAnswer | null;
  error: Error | null;
}

type State = Pick<UseDataAnswer, 'status' | 'query' | 'answer' | 'error'>;
const IDLE: State = { status: 'idle', query: null, answer: null, error: null };

/**
 * Answers a question about data with figures the data engine computes. The model writes a query from the
 * column names and types; it never sees a row and never adds up a number.
 *
 * Pass what `useDataSource` returns, or any `DataSource`.
 *
 * @see node_modules/@koiwu/react-hooklink-ai/docs/use-data-answer.md
 */
export function useDataAnswer(
  data: DataSource | { source: DataSource | null } | null | undefined,
  { model, maxGroups = 100 }: DataAnswerOptions,
): UseDataAnswer {
  const source = !data ? null : 'source' in data ? data.source : data;
  const [state, setState] = useState<State>(IDLE);
  const running = useRef<AbortController | null>(null);
  const latest = useRef({ model, maxGroups });
  useEffect(() => {
    latest.current = { model, maxGroups };
  });

  // Figures about other data are not an answer about this data.
  const [of, setOf] = useState(source);
  if (of !== source) {
    setOf(source);
    setState(IDLE);
  }
  useEffect(() => () => running.current?.abort(), [source]);

  const reset = useCallback(() => {
    running.current?.abort();
    setState(IDLE);
  }, []);

  const ask = useCallback(
    async (question: string) => {
      running.current?.abort();
      const controller = new AbortController();
      running.current = controller;
      const { signal } = controller;
      setState({ ...IDLE, status: 'asking' });
      let query: DataQuery | null = null;
      try {
        const snapshot = source?.getSnapshot();
        if (!source || snapshot?.status !== 'ready') throw new Error('The data is not open yet.');
        const input = await latest.current.model({ tool: queryTool(snapshot.columns), question, signal });
        if (signal.aborted) return;
        if (input === null || input === undefined) throw new Error('The model did not ask for any figures.');
        query = validateQuery(input, snapshot.columns);
        setState({ ...IDLE, status: 'asking', query });
        const answer = await runQuery(source, query, signal, latest.current.maxGroups);
        if (!signal.aborted) setState({ status: 'done', query, answer, error: null });
      } catch (error) {
        if (!signal.aborted) setState({ status: 'error', query, answer: null, error: error instanceof Error ? error : new Error(String(error)) });
      }
    },
    [source],
  );

  return { ...state, ask, reset };
}
