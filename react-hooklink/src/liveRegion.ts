// Internal. The live regions behind `useAnnouncer`, shared by every component
// that announces into the same container.
import { LIVE_ATTRIBUTE } from './marks';

export type Priority = 'polite' | 'assertive';

interface Host {
  element: HTMLElement;
  regions: Record<Priority, HTMLElement>;
  users: number;
}

// How long a message stays in the page after it has been read, and how many
// can wait at once. A screen reader reads what is added, so old ones can go.
const KEEP_FOR = 5000;
const MOST = 8;

// Created on first use, so importing this does nothing.
const hosts = /* @__PURE__ */ new Map<HTMLElement, Host>();

function create(container: HTMLElement): Host {
  const element = document.createElement('div');
  element.setAttribute(LIVE_ATTRIBUTE, '');
  // Visually hidden, but still in the page for assistive technology to find.
  Object.assign(element.style, {
    position: 'absolute',
    width: '1px',
    height: '1px',
    margin: '-1px',
    padding: '0',
    border: '0',
    overflow: 'hidden',
    clip: 'rect(0 0 0 0)',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
  });

  // The role alone sets how urgent a region is. Both roles also say "read the
  // whole region again on every change", which would repeat earlier messages
  // that are still in it, so that is turned off.
  const region = (role: 'status' | 'alert') => {
    const node = element.appendChild(document.createElement('div'));
    node.setAttribute('role', role);
    node.setAttribute('aria-atomic', 'false');
    return node;
  };

  container.append(element);
  return { element, regions: { polite: region('status'), assertive: region('alert') }, users: 0 };
}

/** A host for `container`, made again if the page has taken it away. */
function hostFor(container: HTMLElement): Host {
  let host = hosts.get(container);
  if (host && !host.element.isConnected) {
    // Something replaced the container's content, as React does with text.
    const { users } = host;
    host = { ...create(container), users };
    hosts.set(container, host);
  }
  if (!host) {
    host = create(container);
    hosts.set(container, host);
  }
  return host;
}

export function join(container: HTMLElement): () => void {
  hostFor(container).users++;

  return () => {
    const host = hosts.get(container);
    if (host && --host.users <= 0) {
      host.element.remove();
      hosts.delete(container);
    }
  };
}

export function say(container: HTMLElement, message: string, priority: Priority): void {
  const region = hostFor(container).regions[priority];
  // Each message is a new node, so that two in a row are both offered to a
  // screen reader, in order, and so is the same one twice.
  const node = region.appendChild(document.createElement('div'));
  node.textContent = message;
  setTimeout(() => node.remove(), KEEP_FOR);
  while (region.childElementCount > MOST) region.firstElementChild?.remove();
}
