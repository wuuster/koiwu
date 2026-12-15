// Internal. What can take focus, and what Tab stops on.

/** Elements that can be given focus, whether or not Tab reaches them. */
export const FOCUSABLE =
  'a[href],button,input,select,textarea,summary,iframe,audio[controls],video[controls],[contenteditable]:not([contenteditable="false"]),[tabindex]';

/** Whether the page hides `element`, or something around it up to `root`, from view. */
export function hidden(element: HTMLElement, root?: HTMLElement): boolean {
  if (['hidden', 'collapse'].includes(getComputedStyle(element).visibility)) return true;
  // `display: none` on an ancestor hides everything inside it.
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    if (node.hasAttribute('hidden') || node.hasAttribute('inert')) return true;
    if (getComputedStyle(node).display === 'none') return true;
    if (node === root) break;
  }
  return false;
}

/** Whether a radio button is the one Tab stops on in its group. */
function isStop(radio: HTMLInputElement, all: readonly HTMLElement[]): boolean {
  // Only radio buttons with the same, non-empty name make a group, as in HTML.
  if (!radio.name) return true;
  const group = all.filter(
    (other): other is HTMLInputElement =>
      other instanceof HTMLInputElement &&
      other.type === 'radio' &&
      other.name === radio.name &&
      other.form === radio.form,
  );
  // A group is one stop: its checked button, or else its first.
  return radio === (group.find((other) => other.checked) ?? group[0]);
}

/**
 * The elements inside `root` that Tab stops on, in order. A positive `tabindex`
 * is treated as 0. Shadow DOM and other documents are not entered.
 */
export function tabbable(root: HTMLElement): HTMLElement[] {
  const found = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(
    (element) =>
      !element.matches(':disabled') &&
      !(element instanceof HTMLInputElement && element.type === 'hidden') &&
      // A negative tabindex can take focus from a script, but Tab skips it. One that is
      // not a number counts as none, as it does for a browser.
      !(Number.parseInt(element.getAttribute('tabindex') ?? '', 10) < 0) &&
      !hidden(element, root),
  );

  return found.filter(
    (element) => !(element instanceof HTMLInputElement && element.type === 'radio') || isStop(element, found),
  );
}
