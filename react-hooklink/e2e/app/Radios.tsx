import { useCallback } from 'react';
import { useBoolean, useFocusTrap, useInert } from '@koiwu/react-hooklink';
import { Styles } from './Styles';

// A trap that ends in radio buttons without a name. Each one is a Tab stop of its own.
export function Radios() {
  const open = useBoolean(true);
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
    <>
      <Styles />
      <main>
        <h1>Radios</h1>
        <button id="before">Before</button>
      </main>
      {open.value && (
        <div ref={ref} role="dialog" aria-modal="true" aria-label="Options">
          <button id="first">First</button>
          {/* Tab skips it, and a script can still focus it. */}
          <input type="radio" id="script" tabIndex={-1} aria-label="By script" />
          <fieldset>
            <legend>Size</legend>
            <input type="radio" name="size" id="small" aria-label="Small" />
            <input type="radio" name="size" id="large" aria-label="Large" defaultChecked />
          </fieldset>
          <input type="radio" id="one" aria-label="One" />
          <input type="radio" id="two" aria-label="Two" />
        </div>
      )}
    </>
  );
}
