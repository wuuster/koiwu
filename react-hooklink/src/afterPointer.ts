// Checking a field as it is left can add a message above what is being clicked. The page moves between the press and the
// release, the release lands somewhere else, and there is no click. So while a pointer is down, the check waits.

let held = false;
const watched = new WeakSet<Document>();
const waiting = new Set<() => void>();

const hold = () => void (held = true);

function release() {
  if (!held) return;
  held = false;
  // after the click, which follows the release at once
  setTimeout(() => {
    // unless another press has begun: what waits, waits for its release
    if (held) return;
    for (const run of [...waiting]) {
      waiting.delete(run);
      run();
    }
  });
}

/** Starts to follow the pointer in a document. Safe to call often, and on a server, where it does nothing. */
export function watchPointer(target: Document | undefined = typeof document === 'undefined' ? undefined : document): void {
  if (!target?.addEventListener || watched.has(target)) return;
  watched.add(target);
  // a tap sends mousedown, which moves the focus, some time after pointerup: it holds again
  for (const type of ['pointerdown', 'mousedown']) target.addEventListener(type, hold, true);
  // a drag, a menu, a key or a switch to another window can each take the release away
  for (const type of ['pointerup', 'mouseup', 'pointercancel', 'dragend', 'contextmenu', 'keydown']) target.addEventListener(type, release, true);
  // and if it was lost some other way, the pointer is next seen with nothing pressed
  target.addEventListener('pointermove', (event) => void ((event as PointerEvent).buttons === 0 && release()), true);
  target.defaultView?.addEventListener('blur', release);
}

/** Runs now, or when the pointer that is down has been released. */
export function afterPointer(run: () => void): void {
  if (held) waiting.add(run);
  else run();
}
