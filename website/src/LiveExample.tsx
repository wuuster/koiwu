import { type ReactNode, Suspense, useSyncExternalStore } from 'react';

const subscribe = () => () => {};
const onClient = () => true;
const onServer = () => false;

/** Keep the server and first hydration render identical. Lazy demos need a browser. */
export function LiveExample({ children }: { children: ReactNode }) {
  const ready = useSyncExternalStore(subscribe, onClient, onServer);
  const fallback = <p className="lab-loading" role="status">Loading the live example…</p>;
  return ready ? <Suspense fallback={fallback}>{children}</Suspense> : fallback;
}
