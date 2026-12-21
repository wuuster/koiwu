import { useState } from 'react';
import {
  useClipboard,
  useElement,
  useElementSize,
  useIdle,
  useIntersectionObserver,
  useInterval,
  useOnlineStatus,
  usePageVisibility,
  useWindowSize,
} from '@koiwu/react-hooklink';
import { Card } from '../Card';

// #region useElementSize
function ElementSizeDemo() {
  const { ref, width, height } = useElementSize<HTMLDivElement>();

  return (
    <Card name="useElementSize" hint="Drag the bottom right corner of the box.">
      <div ref={ref} className="pad resizable">
        {Math.round(width)} × {Math.round(height)}
      </div>
    </Card>
  );
}
// #endregion

// #region useWindowSize
function WindowSizeDemo() {
  const { width, height } = useWindowSize();

  return (
    <Card name="useWindowSize" hint="Resize the window.">
      <p>Width: {width}px</p>
      <p>Height: {height}px</p>
    </Card>
  );
}
// #endregion

// #region useIntersectionObserver
function IntersectionObserverDemo() {
  const [box, boxRef] = useElement<HTMLDivElement>();
  const { ref, isIntersecting } = useIntersectionObserver<HTMLDivElement>({ root: box, threshold: 0.6 });

  return (
    <Card name="useIntersectionObserver" hint="Scroll until the marked row is in view.">
      <p>Marked row: {isIntersecting ? 'in view' : 'out of view'}</p>
      <div ref={boxRef} className="pad scroller" role="region" aria-label="Rows to scroll" tabIndex={0}>
        {Array.from({ length: 16 }, (_, i) =>
          i === 11 ? (
            <div key={i} ref={ref} className="marked">The marked row</div>
          ) : (
            <div key={i}>Row {i + 1}</div>
          ),
        )}
      </div>
    </Card>
  );
}
// #endregion

// #region useClipboard
function ClipboardDemo() {
  const { copy, copied, error } = useClipboard();
  const [text, setText] = useState('Hello from Hooklink');

  return (
    <Card name="useClipboard" hint="Copy the text, then paste it somewhere.">
      <input aria-label="text to copy" value={text} onChange={(e) => setText(e.target.value)} />
      <button onClick={() => copy(text)}>{copied ? 'Copied' : 'Copy'}</button>
      {Boolean(error) && <p className="error">This browser did not allow copying.</p>}
    </Card>
  );
}
// #endregion

// #region useIdle
function IdleDemo() {
  const idle = useIdle(3000);

  return (
    <Card name="useIdle" hint="Keep still for three seconds.">
      <p>{idle ? 'You are idle.' : 'You are active.'}</p>
    </Card>
  );
}
// #endregion

// #region useOnlineStatus
function OnlineStatusDemo() {
  const online = useOnlineStatus();

  return (
    <Card name="useOnlineStatus" hint="Turn your network off and on again.">
      <p>{online ? 'You are online.' : 'You are offline.'}</p>
    </Card>
  );
}
// #endregion

// #region usePageVisibility
function PageVisibilityDemo() {
  const visible = usePageVisibility();
  const [seconds, setSeconds] = useState(0);
  useInterval(() => setSeconds((s) => s + 1), visible ? 1000 : null);

  return (
    <Card name="usePageVisibility" hint="Switch to another tab: the count waits for you.">
      <p>Seconds watched: {seconds}</p>
    </Card>
  );
}
// #endregion

export {
  ElementSizeDemo,
  WindowSizeDemo,
  IntersectionObserverDemo,
  ClipboardDemo,
  IdleDemo,
  OnlineStatusDemo,
  PageVisibilityDemo,
};
