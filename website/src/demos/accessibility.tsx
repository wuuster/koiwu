import { useCallback, useId, useState } from 'react';
import {
  useAnnouncer,
  useBoolean,
  useElement,
  useEventListener,
  useFocusTrap,
  useFocusVisible,
  useInert,
  useKeyStroke,
  useReducedMotion,
  useRestoreFocus,
  useRovingTabIndex,
  useScrollLock,
} from '@koiwu/react-hooklink';
import { Card } from '../Card';

// #region useReducedMotion
function ReducedMotionDemo() {
  const reduced = useReducedMotion();
  const [box, boxRef] = useElement<HTMLDivElement>();

  const scrollTo = (top: number) => box?.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });

  return (
    <Card name="useReducedMotion" hint="Switch “Reduce motion” on in your system settings: this page follows at once.">
      <p>
        Reduced motion: <b>{reduced ? 'on, so it jumps' : 'off, so it glides'}</b>
      </p>
      <button onClick={() => scrollTo(box?.scrollHeight ?? 0)}>Go to the end</button>
      <button onClick={() => scrollTo(0)}>Back to the start</button>
      <div ref={boxRef} className="pad scroller" role="region" aria-label="Rows to scroll" tabIndex={0}>
        {Array.from({ length: 30 }, (_, i) => (
          <div key={i}>Row {i + 1}</div>
        ))}
      </div>
    </Card>
  );
}
// #endregion

// #region useScrollLock
function ScrollLockDemo() {
  const locked = useBoolean();
  useScrollLock(locked.value);

  return (
    <Card name="useScrollLock" hint="Lock the page, then try to scroll it. The box still scrolls.">
      <button aria-pressed={locked.value} onClick={locked.toggle}>
        Lock page scrolling
      </button>
      <p>Page scrolling is {locked.value ? 'locked' : 'free'}.</p>
      <div className="pad scroller" role="region" aria-label="Rows to scroll" tabIndex={0}>
        {Array.from({ length: 20 }, (_, i) => (
          <div key={i}>Row {i + 1}</div>
        ))}
      </div>
    </Card>
  );
}
// #endregion

// #region useRestoreFocus
function RestoreFocusDemo() {
  const open = useBoolean();
  const [focused, setFocused] = useState('nothing yet');
  useRestoreFocus(open.value);
  useKeyStroke('esc', open.setFalse);
  useEventListener('focusin', (event) => {
    const element = event.target as HTMLElement;
    setFocused(element.getAttribute('aria-label') ?? element.textContent ?? element.tagName);
  });

  return (
    <Card name="useRestoreFocus" hint="Open the box, then close it with Done or Escape. Focus goes back to Rename.">
      <button onClick={open.setTrue}>Rename</button>
      {open.value && (
        <div role="dialog" aria-label="Rename" className="popover">
          <input aria-label="New name" autoFocus />
          <button onClick={open.setFalse}>Done</button>
        </div>
      )}
      <p>Focus is on: {focused}</p>
    </Card>
  );
}
// #endregion

// #region useFocusTrap
function FocusTrapDemo() {
  const open = useBoolean();
  const title = useId();
  useScrollLock(open.value);
  useKeyStroke('esc', open.setFalse);
  const trap = useFocusTrap<HTMLDivElement>(open.value);
  const inert = useInert<HTMLDivElement>(open.value);
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      trap(node);
      inert(node);
    },
    [trap, inert],
  );

  return (
    <Card name="useFocusTrap" hint="Open the dialog and press Tab: focus stays inside. Escape closes it.">
      <button onClick={open.setTrue}>Delete file</button>
      {open.value && (
        <div ref={ref} className="backdrop">
          <div role="dialog" aria-modal="true" aria-labelledby={title} className="modal">
            <h2 id={title}>Delete this file?</h2>
            <p>This cannot be undone.</p>
            <div className="row">
              <button onClick={open.setFalse}>Cancel</button>
              <button className="danger" onClick={open.setFalse}>
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
// #endregion

// #region useInert
function InertDemo() {
  const open = useBoolean();
  const title = useId();
  const ref = useInert<HTMLDivElement>(open.value);
  useRestoreFocus(open.value);
  useKeyStroke('esc', open.setFalse);

  return (
    <Card name="useInert" hint="Open the panel. Nothing behind it can be reached with Tab, a click or a screen reader.">
      <button onClick={open.setTrue}>Open the panel</button>
      {open.value && (
        <div ref={ref} className="backdrop">
          <div role="dialog" aria-modal="true" aria-labelledby={title} className="modal">
            <h2 id={title}>Notifications</h2>
            <p>You have no new notifications.</p>
            <div className="row">
              <button autoFocus onClick={open.setFalse}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
}
// #endregion

// #region useAnnouncer
function AnnouncerDemo() {
  const announce = useAnnouncer();
  const [message, setMessage] = useState('3 results');
  const [sent, setSent] = useState('nothing yet');

  const send = (priority?: 'assertive') => {
    announce(message, priority);
    setSent(`${message} (${priority ?? 'polite'})`);
  };

  return (
    <Card name="useAnnouncer" hint="Turn on a screen reader (VoiceOver: Cmd + F5), type a message and send it.">
      <input aria-label="Message" value={message} onChange={(e) => setMessage(e.target.value)} />
      <button onClick={() => send()}>Announce</button>
      <button onClick={() => send('assertive')}>Announce as alert</button>
      <p>Sent: {sent}</p>
    </Card>
  );
}
// #endregion

// #region useRovingTabIndex
function RovingTabIndexDemo() {
  const [skip, setSkip] = useState(false);
  const { getContainerProps, getItemProps, activeIndex } = useRovingTabIndex<HTMLDivElement>({ skipDisabled: skip });
  const [pressed, setPressed] = useState('nothing yet');

  return (
    <Card name="useRovingTabIndex" hint="Tab into the toolbar once, then use the arrow keys, Home and End.">
      <div role="toolbar" aria-label="Text formatting" className="row" {...getContainerProps()}>
        <button {...getItemProps(0)} onClick={() => setPressed('Bold')}>
          Bold
        </button>
        <button {...getItemProps(1)} onClick={() => setPressed('Italic')}>
          Italic
        </button>
        <button {...getItemProps(2)} aria-disabled="true">
          Underline
        </button>
        <button {...getItemProps(3)} disabled>
          Strike
        </button>
        <button {...getItemProps(4)} onClick={() => setPressed('Link')}>
          Link
        </button>
      </div>
      <label>
        <input type="checkbox" checked={skip} onChange={(e) => setSkip(e.target.checked)} /> Skip Underline
        (aria-disabled)
      </label>
      <p>
        Tab stop: item {activeIndex}. Pressed: {pressed}.
      </p>
    </Card>
  );
}
// #endregion

// #region useFocusVisible
function FocusVisibleDemo() {
  const { ref: buttonRef, focusVisible: buttonRing } = useFocusVisible<HTMLButtonElement>();
  const { ref: fieldRef, focusVisible: fieldRing } = useFocusVisible<HTMLInputElement>();

  return (
    <Card name="useFocusVisible" hint="Click the button, then focus it with Tab. A text field always shows its focus.">
      <button ref={buttonRef}>{buttonRing ? 'Save (press Enter)' : 'Save'}</button>
      <input ref={fieldRef} aria-label="Name" placeholder="Name" />
      <p>
        Button ring: {buttonRing ? 'shown' : 'hidden'}. Field ring: {fieldRing ? 'shown' : 'hidden'}.
      </p>
    </Card>
  );
}
// #endregion

export {
  ReducedMotionDemo,
  ScrollLockDemo,
  RestoreFocusDemo,
  FocusTrapDemo,
  InertDemo,
  AnnouncerDemo,
  RovingTabIndexDemo,
  FocusVisibleDemo,
};
