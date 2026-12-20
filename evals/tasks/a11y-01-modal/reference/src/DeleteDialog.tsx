import { useBoolean, useFocusTrap, useKeyStroke } from '@koiwu/react-hooklink';

export function DeleteDialog({ onDelete }: { onDelete: () => void }) {
  const open = useBoolean();
  const ref = useFocusTrap<HTMLDivElement>(open.value);
  useKeyStroke('esc', open.setFalse);

  return (
    <>
      <button onClick={open.setTrue}>Delete file</button>
      {open.value && (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="Delete this file?">
          <button onClick={open.setFalse}>Cancel</button>
          <button
            onClick={() => {
              onDelete();
              open.setFalse();
            }}
          >
            Delete
          </button>
        </div>
      )}
    </>
  );
}
