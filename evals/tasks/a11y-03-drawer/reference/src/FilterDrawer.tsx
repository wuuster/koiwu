import { useBoolean, useInert, useScrollLock } from '@koiwu/react-hooklink';

export function FilterDrawer() {
  const open = useBoolean();
  useScrollLock(open.value);
  const ref = useInert<HTMLDivElement>(open.value);

  return (
    <>
      <button onClick={open.setTrue}>Filters</button>
      {open.value && (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="Filters">
          <button onClick={open.setFalse}>Close</button>
        </div>
      )}
    </>
  );
}
