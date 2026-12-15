import { useAnnouncer, useElement } from '@koiwu/react-hooklink';
import { Styles } from './Styles';

export function NativeDialog() {
  const [dialog, ref] = useElement<HTMLDialogElement>();
  // Inside the dialog, since a modal dialog makes the rest of the page unreachable.
  const announce = useAnnouncer({ container: dialog });

  return (
    <main>
      <Styles />
      <h1>Native dialog</h1>
      <button id="open" onClick={() => dialog?.showModal()}>
        Open
      </button>
      <dialog ref={ref} aria-label="Native" id="native">
        <p>A native modal dialog.</p>
        <button id="announce" onClick={() => announce('Hello from the dialog')}>
          Announce
        </button>
        <button id="alert" onClick={() => announce('Something went wrong', 'assertive')}>
          Alert
        </button>
        <button id="close" onClick={() => dialog?.close()}>
          Close
        </button>
      </dialog>
    </main>
  );
}
