import { version, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';
import { Clipboard } from './Clipboard';
import { PausedTransition, SuspendedTransition } from './Context';
import { Cookie } from './Cookie';
import { Explicit } from './Explicit';
import { Initial } from './Initial';
import { Measure } from './Measure';
import { Sandbox } from './Sandbox';
import { Stored } from './Stored';

const cases: Record<string, ComponentType> = {
  paused: PausedTransition,
  suspended: SuspendedTransition,
  cookie: Cookie,
  explicit: Explicit,
  initial: Initial,
  storage: Stored,
  clipboard: Clipboard,
  measure: Measure,
  sandbox: Sandbox,
};

const Case = cases[new URLSearchParams(location.search).get('case') ?? ''];
document.documentElement.dataset.react = version;
createRoot(document.getElementById('root')!).render(Case ? <Case /> : <p>No such case</p>);
