import { memo, useEffect, useRef, useState } from 'react';
import { useBoolean, useDebounce, useEventCallback, useInterval, useThrottle, useTimeout } from '@koiwu/react-hooklink';
import { Card } from '../Card';

// #region useDebounce
function DebounceDemo() {
  const [text, setText] = useState('');
  const settled = useDebounce(text, 300);

  return (
    <Card name="useDebounce" hint="Updates 300 ms after you stop typing.">
      <input
        aria-label="debounce"
        placeholder="Type here"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <p>Settled value: {settled || '(empty)'}</p>
    </Card>
  );
}
// #endregion

// #region useTimeout
function TimeoutDemo() {
  const toast = useBoolean();
  useTimeout(toast.setFalse, toast.value ? 2000 : null);

  return (
    <Card name="useTimeout" hint="The message hides itself after two seconds.">
      <button onClick={toast.setTrue}>Save</button>
      <p>{toast.value ? 'Saved!' : 'Nothing to show.'}</p>
    </Card>
  );
}
// #endregion

// #region useInterval
function IntervalDemo() {
  const [seconds, setSeconds] = useState(0);
  const running = useBoolean(true);
  useInterval(() => setSeconds((s) => s + 1), running.value ? 1000 : null);

  return (
    <Card name="useInterval" hint="A stopwatch you can pause.">
      <button onClick={running.toggle}>{running.value ? 'Pause' : 'Resume'}</button>
      <button onClick={() => setSeconds(0)}>Reset</button>
      <p>{seconds} seconds</p>
    </Card>
  );
}
// #endregion

// #region useEventCallback
const SendButton = memo(function SendButton({ onSend }: { onSend: () => void }) {
  // Counts the different `onSend` functions received. It should stay at 1.
  const seen = useRef(new Set<() => void>());
  const label = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    seen.current.add(onSend);
    if (label.current) label.current.textContent = String(seen.current.size);
  }, [onSend]);

  return (
    <>
      <button onClick={onSend}>Send</button>
      <p>
        Different functions this button has received: <span ref={label} />
      </p>
    </>
  );
});

function EventCallbackDemo() {
  const [text, setText] = useState('');
  const [sent, setSent] = useState('');
  const send = useEventCallback(() => setSent(text));

  return (
    <Card name="useEventCallback" hint="The function never changes, yet reads the latest text.">
      <input
        aria-label="message"
        placeholder="Message"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <SendButton onSend={send} />
      <p>Last sent: {sent || '(nothing)'}</p>
    </Card>
  );
}
// #endregion

// #region useThrottle
function ThrottleDemo() {
  const [value, setValue] = useState(20);
  const slow = useThrottle(value, 500);

  return (
    <Card name="useThrottle" hint="Drag the slider: the second number follows twice a second.">
      <input
        type="range"
        aria-label="value"
        value={value}
        onChange={(e) => setValue(Number(e.target.value))}
      />
      <p>Now: {value}</p>
      <p>Throttled: {slow}</p>
    </Card>
  );
}
// #endregion

export { DebounceDemo, TimeoutDemo, IntervalDemo, EventCallbackDemo, ThrottleDemo };
