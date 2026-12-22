import { useEffect, useState } from 'react';
import {
  useBoolean,
  useClickOutside,
  useElement,
  useEventListener,
  useKeyStroke,
  useMediaQuery,
  useScroll,
} from '@koiwu/react-hooklink';
import { Card } from '../Card';

// #region useElement
function ElementDemo() {
  const editing = useBoolean();
  const [input, inputRef] = useElement<HTMLInputElement>();

  useEffect(() => input?.focus(), [input]);

  return (
    <Card name="useElement" hint="The input is focused as soon as it appears.">
      {editing.value ? (
        <>
          <input aria-label="rename" ref={inputRef} />
          <button onClick={editing.setFalse}>Done</button>
        </>
      ) : (
        <button onClick={editing.setTrue}>Rename</button>
      )}
    </Card>
  );
}
// #endregion

// #region useEventListener
function EventListenerDemo() {
  const [width, setWidth] = useState<number>();
  useEffect(() => setWidth(window.innerWidth), []);
  useEventListener('resize', () => setWidth(window.innerWidth));

  const [pad, padRef] = useElement<HTMLDivElement>();
  const [point, setPoint] = useState('Move over the box.');
  useEventListener(
    'pointermove',
    (e) => setPoint(`${Math.round(e.offsetX)}, ${Math.round(e.offsetY)}`),
    pad,
  );

  return (
    <Card name="useEventListener" hint="Listens to the window and to one element.">
      <p>Window width: {width ?? '…'}px</p>
      <div ref={padRef} className="pad">
        {point}
      </div>
    </Card>
  );
}
// #endregion

// #region useClickOutside
function ClickOutsideDemo() {
  const menu = useBoolean();
  const ref = useClickOutside<HTMLDivElement>(menu.setFalse);

  return (
    <Card name="useClickOutside" hint="Open the menu, then click anywhere else.">
      <div ref={ref} className="menu">
        <button onClick={menu.toggle}>Menu</button>
        {menu.value && (
          <ul>
            <li>Profile</li>
            <li>Settings</li>
          </ul>
        )}
      </div>
    </Card>
  );
}
// #endregion

// #region useKeyStroke
function KeyStrokeDemo() {
  const [last, setLast] = useState('none yet');
  useKeyStroke('mod+k', () => setLast('Ctrl/Cmd + K'), { preventDefault: true });
  useKeyStroke('?', () => setLast('?'), { ignoreInputs: true });
  useKeyStroke('esc', () => setLast('Escape'));

  return (
    <Card name="useKeyStroke" hint="Press Ctrl/Cmd + K, ? or Escape. ? is ignored while you type.">
      <p>Last shortcut: {last}</p>
      <input aria-label="shortcut test" placeholder="Type ? here" />
    </Card>
  );
}
// #endregion

// #region useScroll
function ScrollDemo() {
  const page = useScroll();
  const [panel, panelRef] = useElement<HTMLDivElement>();
  const inside = useScroll(panel);

  return (
    <Card name="useScroll" hint="Scroll inside the box to track its position.">
      <p>
        Page: {Math.round(page.y)}px. Box: {Math.round(inside.y)}px.
      </p>
      <div ref={panelRef} className="pad scroller" role="region" aria-label="Scrolling box" tabIndex={0}>
        {Array.from({ length: 20 }, (_, i) => (
          <div key={i}>Row {i + 1}</div>
        ))}
      </div>
    </Card>
  );
}
// #endregion

// #region useMediaQuery
function MediaQueryDemo() {
  const wide = useMediaQuery('(min-width: 768px)');
  const dark = useMediaQuery('(prefers-color-scheme: dark)');

  return (
    <Card name="useMediaQuery" hint="Resize the window or switch your system theme.">
      <p>Screen: {wide ? 'wide' : 'narrow'}</p>
      <p>Theme: {dark ? 'dark' : 'light'}</p>
    </Card>
  );
}
// #endregion

export { ElementDemo, EventListenerDemo, ClickOutsideDemo, KeyStrokeDemo, ScrollDemo, MediaQueryDemo };
