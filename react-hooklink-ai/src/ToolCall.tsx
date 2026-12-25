import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useAnnouncer } from '@koiwu/react-hooklink';

export type ToolCallState = 'input-streaming' | 'awaiting-approval' | 'running' | 'done' | 'error' | 'denied';

export interface ToolCallData {
  /** Tells one call from the next when their names and inputs are the same. */
  id?: string;
  name: string;
  input?: unknown;
  state: ToolCallState;
  output?: unknown;
  /** Shown when `state` is `'error'`. */
  error?: string;
}

export interface ToolCallLabels {
  approve: string;
  deny: string;
  states: Record<ToolCallState, string>;
}

const LABELS: ToolCallLabels = {
  approve: 'Approve',
  deny: 'Deny',
  states: {
    'input-streaming': 'Preparing',
    'awaiting-approval': 'Waiting for your approval',
    running: 'Running',
    done: 'Done',
    error: 'Failed',
    denied: 'Denied',
  },
};

export interface ToolCallProps<T extends ToolCallData = ToolCallData> {
  call: T;
  /** A short sentence for what the call does, used as its title and in the buttons' names. The tool's name by default. */
  describe?: (call: T) => string;
  /** Runs the call. Without it there is no Approve button. */
  onApprove?: () => void;
  onDeny?: (reason?: string) => void;
  labels?: Partial<ToolCallLabels>;
  className?: string;
  /** Shown after the inputs, such as your own view of the output. */
  children?: ReactNode;
}

// Inputs are shown as text, never as markup.
const show = (value: unknown): string => {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value, (_key, v: unknown) => (typeof v === 'bigint' ? v.toString() : v)) ?? String(value);
  } catch {
    return '[cannot be shown]';
  }
};

const entries = (input: unknown): Array<[string, string]> => {
  if (input === undefined || input === null) return [];
  if (typeof input !== 'object' || Array.isArray(input)) return [['input', show(input)]];
  return Object.entries(input).map(([key, value]) => [key, show(value)]);
};

/**
 * One tool call a model asked for, with its real inputs and, when it waits, an approval step.
 *
 * Nothing is approved by default: the buttons submit no form and take no focus. They work once, until
 * the call changes. A change of state is announced once.
 *
 * @see node_modules/@koiwu/react-hooklink-ai/docs/tool-call.md
 */
export function ToolCall<T extends ToolCallData = ToolCallData>({ call, describe, onApprove, onDeny, labels, className, children }: ToolCallProps<T>) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const announce = useAnnouncer();
  const title = describe?.(call) ?? call.name;
  const states = { ...LABELS.states, ...labels?.states };
  const approve = labels?.approve ?? LABELS.approve;
  const deny = labels?.deny ?? LABELS.deny;

  // What the person is being asked about. If it changes, an earlier click does not count for it.
  const asked = `${call.id ?? ''}\n${call.name}\n${show(call.input)}`;
  // Every call answered here stays answered, however many others are shown in between, until that call's
  // own state moves on.
  // The ref locks at once; the state is what is drawn.
  const done = useRef(new Set<string>());
  const [answered, setAnswered] = useState<ReadonlySet<string>>(() => new Set());
  useEffect(() => {
    if (call.state !== 'awaiting-approval' && done.current.delete(asked)) setAnswered(new Set(done.current));
  }, [asked, call.state]);

  const before = useRef<ToolCallState | null>(null);
  const spoken = `${title}: ${states[call.state]}`;
  useEffect(() => {
    const was = before.current;
    before.current = call.state;
    if (was === call.state) return;
    // An error is shown with role="alert", which speaks for itself. History that mounts finished stays quiet.
    if (call.state === 'error' || call.state === 'input-streaming') return;
    if (was === null && call.state !== 'awaiting-approval') return;
    announce(spoken);
  }, [call.state, spoken, announce]);

  const answer = (clicks: number, run: () => void) => {
    // The second click of a double click may land on the next call, which was never read.
    if (clicks > 1 || done.current.has(asked)) return;
    done.current.add(asked);
    setAnswered(new Set(done.current));
    // The buttons are about to go: keep focus on this call rather than losing it to the page.
    root.current?.focus();
    try {
      run();
    } catch (error) {
      // Nothing was answered, so the person can try again.
      done.current.delete(asked);
      setAnswered(new Set(done.current));
      throw error;
    }
  };

  const inputs = entries(call.input);
  return (
    <div ref={root} tabIndex={-1} role="group" aria-labelledby={id} className={className} data-hl="tool-call" data-hl-state={call.state}>
      <p id={id} data-hl-part="title">
        {title}
      </p>
      {inputs.length > 0 && (
        <dl data-hl-part="input">
          {inputs.map(([key, value]) => (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {children}
      <p data-hl-part="status">{states[call.state]}</p>
      {call.state === 'error' && call.error && (
        <p role="alert" data-hl-part="error">
          {call.error}
        </p>
      )}
      {call.state === 'awaiting-approval' && !answered.has(asked) && (
        <div data-hl-part="actions">
          {onApprove && (
            <button type="button" data-hl-part="approve" aria-label={`${approve}: ${title}`} onClick={(event) => answer(event.detail, onApprove)}>
              {approve}
            </button>
          )}
          {onDeny && (
            <button type="button" data-hl-part="deny" aria-label={`${deny}: ${title}`} onClick={(event) => answer(event.detail, () => onDeny())}>
              {deny}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
