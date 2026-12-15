import { useFocusVisible } from '@koiwu/react-hooklink';
import { Styles } from './Styles';

export function FocusVisible() {
  const { ref: buttonRef, focusVisible: buttonVisible } = useFocusVisible<HTMLButtonElement>();
  const { ref: inputRef, focusVisible: inputVisible } = useFocusVisible<HTMLInputElement>();
  const { ref: boxRef, focusVisible: boxVisible } = useFocusVisible<HTMLDivElement>();

  return (
    <main>
      <Styles />
      <h1>Focus visible</h1>
      <button id="before">Before</button>
      <button id="button" ref={buttonRef}>
        Button
      </button>
      <input id="input" aria-label="Text" ref={inputRef} />
      <div id="box" tabIndex={0} role="group" aria-label="Box" ref={boxRef}>
        Box
      </div>
      <output id="state">
        {JSON.stringify({ button: buttonVisible, input: inputVisible, box: boxVisible })}
      </output>
    </main>
  );
}
